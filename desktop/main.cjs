'use strict';

/* ==========================================================================
   Blumi — Windows app
   Serves the bundled site on a local address, shows it in its own window,
   lives in the tray, starts with Windows, plans the day each morning and
   sends a note about what is next.
   ========================================================================== */

const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  ipcMain,
  nativeImage,
  shell
} = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const schedule = require('./schedule.cjs');

const APP_NAME = 'Blumi';
const SITE_DIR = path.join(__dirname, 'site');
const ICON_ICO = path.join(__dirname, 'assets', 'icon.ico');
const ICON_PNG = path.join(__dirname, 'assets', 'icon.png');
const PREFERRED_PORT = 43110;
const START_IN_TRAY = process.argv.includes('--background');
const MORNING_WAIT_MS = 45000;
const TICK_MS = 20000;
const MORNING_TIMES = ['06:00', '07:00', '08:00', '09:00', '10:00'];

const DEFAULT_SETTINGS = {
  openAtLogin: true,
  morningPlan: true,
  morningTime: '07:00',
  nextReminders: true,
  remindBefore: 10,
  closeToTray: true,
  lastMorningDate: ''
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

let settings = { ...DEFAULT_SETTINGS };
let settingsFile = '';
let mainWindow = null;
let tray = null;
let server = null;
let baseUrl = '';
let lastPlan = null;
let sentReminders = new Set();
let morningPending = null;
let morningTimer = null;
let tickTimer = null;
let isQuitting = false;

/* Match the Start menu shortcut's app id, so Windows shows Blumi's name and
   icon on its notes instead of a blank Electron entry. */
if (process.platform === 'win32') app.setAppUserModelId('com.blumi.desktop');

const log = (...args) => console.log('[blumi]', ...args);

/* ---- settings ----------------------------------------------------------- */

function sanitiseSettings() {
  settings.openAtLogin = Boolean(settings.openAtLogin);
  settings.morningPlan = Boolean(settings.morningPlan);
  settings.nextReminders = Boolean(settings.nextReminders);
  settings.closeToTray = Boolean(settings.closeToTray);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(settings.morningTime))) settings.morningTime = '07:00';
  settings.remindBefore = Math.min(60, Math.max(1, Number(settings.remindBefore) || 10));
  settings.lastMorningDate = typeof settings.lastMorningDate === 'string' ? settings.lastMorningDate : '';
}

function loadSettings() {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  try {
    const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (saved[key] !== undefined) settings[key] = saved[key];
      }
    }
  } catch (error) { /* first run */ }
  sanitiseSettings();
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
  } catch (error) {
    log('could not save settings:', error.message);
  }
}

function publicSettings() {
  const { lastMorningDate, ...rest } = settings;
  return { ...rest };
}

function applyLoginItem() {
  if (process.env.BLUMI_NO_LOGIN_ITEM === '1') return;
  try {
    const args = app.isPackaged ? ['--background'] : [app.getAppPath(), '--background'];
    app.setLoginItemSettings({
      openAtLogin: Boolean(settings.openAtLogin),
      path: process.execPath,
      args
    });
  } catch (error) {
    log('could not set login item:', error.message);
  }
}

function updateSettings(patch) {
  if (!patch || typeof patch !== 'object') return publicSettings();
  const before = { ...settings };
  const allowed = ['openAtLogin', 'morningPlan', 'morningTime', 'nextReminders', 'remindBefore', 'closeToTray'];
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) settings[key] = patch[key];
  }
  sanitiseSettings();

  /* Turning the morning plan on, or moving its time, after the new time has
     already passed should not fire at once. It starts the next morning. */
  if (before.morningPlan !== settings.morningPlan || before.morningTime !== settings.morningTime) {
    const now = new Date();
    const due = schedule.minutesOf(settings.morningTime);
    if (settings.morningPlan && due != null && schedule.minutesNow(now) >= due) {
      settings.lastMorningDate = schedule.dateKey(now);
    }
  }

  saveSettings();
  if (before.openAtLogin !== settings.openAtLogin) applyLoginItem();
  refreshTray();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('settings:changed', publicSettings());
  }
  return publicSettings();
}

/* ---- local site server -------------------------------------------------- */

function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  } catch (error) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';

  const file = path.normalize(path.join(SITE_DIR, pathname));
  if (file !== SITE_DIR && !file.startsWith(SITE_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Forbidden');
    return;
  }

  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      const notFound = path.join(SITE_DIR, '404.html');
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      if (fs.existsSync(notFound)) fs.createReadStream(notFound).pipe(res);
      else res.end('Not found');
      return;
    }

    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
}

function tryListen(instance, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      instance.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      instance.removeListener('error', onError);
      resolve(instance.address().port);
    };
    instance.once('error', onError);
    instance.once('listening', onListening);
    instance.listen(port, '127.0.0.1');
  });
}

async function startServer() {
  server = http.createServer(handleRequest);
  let port;
  try {
    port = await tryListen(server, PREFERRED_PORT);
  } catch (error) {
    port = await tryListen(server, 0);
  }
  baseUrl = `http://127.0.0.1:${port}`;
  log('site at', baseUrl);
}

/* ---- notifications ------------------------------------------------------ */

function notificationIcon() {
  return fs.existsSync(ICON_PNG) ? ICON_PNG : ICON_ICO;
}

function showNote(title, body) {
  if (!Notification.isSupported()) {
    log('notes are not supported on this machine');
    return false;
  }
  try {
    const note = new Notification({ title, body, icon: notificationIcon() });
    note.on('click', () => showWindow());
    note.on('show', () => log('note shown:', title, '-', body));
    note.on('failed', (_event, error) => log('note failed:', error));
    note.show();
    return true;
  } catch (error) {
    log('note error:', error.message);
    return false;
  }
}

function sendTestNote() {
  return showNote('Blumi is ready', 'This is a test note. Blumi will tell you what is next.');
}

function tellNext() {
  const now = new Date();
  const today = schedule.dateKey(now);
  if (!lastPlan || !lastPlan.signedIn || lastPlan.sample || lastPlan.date !== today) {
    showNote('Blumi', 'Open Blumi to see your plan for today.');
    return;
  }
  const next = schedule.nextBlock(lastPlan, now);
  if (!next) {
    showNote('Blumi', lastPlan.blocks.length ? 'Nothing left on today\'s plan.' : 'Nothing planned for today yet.');
    return;
  }
  const { block, current } = next;
  const title = current
    ? `Now · ${block.title}`
    : block.start
      ? `${block.start} · ${block.title}`
      : block.title;
  showNote(title, block.why || 'From today\'s plan.');
}

/* ---- the day ------------------------------------------------------------ */

function sanitisePlan(input) {
  if (!input || typeof input !== 'object') return null;
  const blocks = Array.isArray(input.blocks)
    ? input.blocks
      .slice(0, 40)
      .map((block) => ({
        start: typeof block?.start === 'string' ? block.start.slice(0, 5) : '',
        end: typeof block?.end === 'string' ? block.end.slice(0, 5) : '',
        title: typeof block?.title === 'string' ? block.title.slice(0, 200) : '',
        why: typeof block?.why === 'string' ? block.why.slice(0, 300) : ''
      }))
      .filter((block) => block.title.trim())
    : [];

  return {
    date: typeof input.date === 'string' ? input.date : '',
    sample: Boolean(input.sample),
    signedIn: Boolean(input.signedIn),
    plannedAt: typeof input.plannedAt === 'string' ? input.plannedAt.slice(0, 5) : '',
    note: typeof input.note === 'string' ? input.note.slice(0, 300) : '',
    blocks
  };
}

function onPlanUpdate(event, payload) {
  if (!isTrusted(event)) return;
  const plan = sanitisePlan(payload);
  if (!plan) return;

  if (!lastPlan || lastPlan.date !== plan.date) {
    sentReminders = new Set([...sentReminders].filter((key) => key.startsWith(`${plan.date}|`)));
  }
  lastPlan = plan;
  refreshTray();

  if (morningPending) {
    const today = schedule.dateKey(new Date());
    if (plan.date === today && plan.signedIn && plan.plannedAt) finishMorning(plan);
  }
}

function requestPlanNow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  const send = () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('plan:now');
  };
  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', () => setTimeout(send, 500));
  } else {
    send();
  }
}

function startMorning(now) {
  const date = schedule.dateKey(now);
  morningPending = { date };
  if (morningTimer) clearTimeout(morningTimer);
  morningTimer = setTimeout(() => {
    if (!morningPending) return;
    morningPending = null;
    settings.lastMorningDate = date;
    saveSettings();
    refreshTray();
    log('morning: no fresh plan arrived; will try again tomorrow');
  }, MORNING_WAIT_MS);

  log('morning: asking the app for today\'s plan');
  requestPlanNow();
  refreshTray();
}

function finishMorning(plan) {
  if (!morningPending) return;
  const date = morningPending.date;
  if (morningTimer) {
    clearTimeout(morningTimer);
    morningTimer = null;
  }
  morningPending = null;
  settings.lastMorningDate = date;
  saveSettings();
  refreshTray();

  if (!plan || !plan.signedIn || plan.sample || !plan.blocks.length) {
    log('morning: no blocks to note');
    return;
  }

  const first = plan.blocks[0];
  const second = plan.blocks[1];
  let body = `${first.start ? `${first.start} · ` : ''}${first.title}`;
  if (second) body += ` — then ${second.start ? `${second.start} · ` : ''}${second.title}`;
  if (body.length > 200) body = `${body.slice(0, 197)}…`;
  showNote('Your plan for today', body);
}

function tick() {
  const now = new Date();
  if (schedule.shouldRunMorning(settings, now) && !morningPending) startMorning(now);

  if (lastPlan && settings.nextReminders) {
    const reminder = schedule.dueReminder(lastPlan, settings, now, sentReminders);
    if (reminder) {
      sentReminders.add(reminder.key);
      showNote(reminder.title, reminder.body);
    }
  }
}

/* ---- window ------------------------------------------------------------- */

function nextLine() {
  if (!lastPlan) return 'No plan loaded yet';
  if (!lastPlan.signedIn) return 'Sign in to plan your day';
  if (lastPlan.sample) return 'Sample plan — connect an app';
  const today = schedule.dateKey(new Date());
  if (lastPlan.date !== today) return 'No plan yet today';
  const next = schedule.nextBlock(lastPlan, new Date());
  if (!next) return lastPlan.blocks.length ? 'Nothing left today' : 'Nothing planned today';
  return next.current
    ? `Now: ${next.block.title}`
    : `Next ${next.block.start}: ${next.block.title}`;
}

function createWindow() {
  const icon = fs.existsSync(ICON_ICO) ? ICON_ICO : ICON_PNG;
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 380,
    minHeight: 620,
    title: APP_NAME,
    backgroundColor: '#ffffff',
    icon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  mainWindow.loadURL(`${baseUrl}/app.html`);

  mainWindow.once('ready-to-show', () => {
    if (!START_IN_TRAY) mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (isQuitting || !settings.closeToTray) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(baseUrl)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 980,
          height: 780,
          autoHideMenuBar: true,
          icon,
          backgroundColor: '#ffffff'
        }
      };
    }
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (/^(mailto:|tel:)/.test(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/* ---- tray --------------------------------------------------------------- */

function refreshTray() {
  if (!tray) return;
  tray.setToolTip(`${APP_NAME} — ${nextLine()}`);

  const template = [
    { label: nextLine(), enabled: false },
    { type: 'separator' },
    { label: 'Open Blumi', click: showWindow },
    { label: 'Plan today now', click: requestPlanNow },
    { label: 'What\'s next?', click: tellNext },
    { type: 'separator' },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: settings.openAtLogin,
      click: (item) => updateSettings({ openAtLogin: item.checked })
    },
    {
      label: 'Plan every morning',
      type: 'checkbox',
      checked: settings.morningPlan,
      click: (item) => updateSettings({ morningPlan: item.checked })
    },
    {
      label: `Morning time (${settings.morningTime})`,
      submenu: MORNING_TIMES.map((time) => ({
        label: time,
        type: 'radio',
        checked: settings.morningTime === time,
        click: () => updateSettings({ morningTime: time })
      }))
    },
    {
      label: 'Notes before each block',
      type: 'checkbox',
      checked: settings.nextReminders,
      click: (item) => updateSettings({ nextReminders: item.checked })
    },
    {
      label: 'Keep running in the tray',
      type: 'checkbox',
      checked: settings.closeToTray,
      click: (item) => updateSettings({ closeToTray: item.checked })
    },
    { type: 'separator' },
    { label: 'Send a test note', click: sendTestNote },
    { type: 'separator' },
    {
      label: 'Quit Blumi',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ];

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  const iconPath = fs.existsSync(ICON_ICO) ? ICON_ICO : ICON_PNG;
  let image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) image = nativeImage.createFromPath(ICON_PNG);
  tray = new Tray(image);
  tray.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) mainWindow.hide();
    else showWindow();
  });
  tray.on('double-click', showWindow);
  refreshTray();
}

/* ---- IPC ---------------------------------------------------------------- */

function isTrusted(event) {
  const frame = event.senderFrame;
  return Boolean(frame && baseUrl && frame.url.startsWith(baseUrl));
}

ipcMain.handle('app:info', (event) => {
  if (!isTrusted(event)) return null;
  return {
    version: app.getVersion(),
    packaged: app.isPackaged,
    url: baseUrl,
    platform: process.platform
  };
});

ipcMain.handle('settings:get', (event) => {
  if (!isTrusted(event)) return null;
  return publicSettings();
});

ipcMain.handle('settings:set', (event, patch) => {
  if (!isTrusted(event)) return null;
  return updateSettings(patch);
});

ipcMain.handle('note:test', (event) => {
  if (!isTrusted(event)) return false;
  return sendTestNote();
});

ipcMain.handle('note:next', (event) => {
  if (!isTrusted(event)) return false;
  tellNext();
  return true;
});

ipcMain.on('plan:update', onPlanUpdate);

/* ---- boot --------------------------------------------------------------- */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(async () => {
    loadSettings();
    await startServer();
    Menu.setApplicationMenu(null);
    createWindow();
    createTray();
    applyLoginItem();

    tick();
    tickTimer = setInterval(tick, TICK_MS);
    if (tickTimer.unref) tickTimer.unref();
  });

  app.on('activate', () => showWindow());

  /* The app lives in the tray, so closing the window is not quitting. */
  app.on('window-all-closed', () => {});

  app.on('before-quit', () => {
    isQuitting = true;
    if (tickTimer) clearInterval(tickTimer);
    if (morningTimer) clearTimeout(morningTimer);
    if (server) server.close();
  });
}
