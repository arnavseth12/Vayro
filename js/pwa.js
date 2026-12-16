/* ==========================================================================
   Blumi — install and the morning note
   Two small, honest things:
   1. "Install Blumi" appears only when the browser offers it.
   2. One calm card asks about a 09:00 note. It is a browser notice from the
      open tab, not a push server. Nothing is sent while the tab is closed.
   Both stay out of the way, and both can be tried again after a reset.
   ========================================================================== */

(function () {
  'use strict';

  const NOTICE_KEY = 'blumi-notice-asked';
  const PREF_KEY = 'blumi-morning-notice';
  const LAST_KEY = 'blumi-morning-last';
  const INSTALL_KEY = 'blumi-install-choice';
  const NOTICE_AT = { hours: 9, minutes: 0 };

  function read(key) {
    try {
      return localStorage.getItem(key) || '';
    } catch (error) {
      return '';
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      /* private mode: the choice lasts for this page only */
    }
  }

  function dayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  }

  function dayStart() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return start;
  }

  /* ---- service worker ---------------------------------------------------- */

  function registerWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    const secure = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!secure) return;

    navigator.serviceWorker
      .register('sw.js', { scope: './', updateViaCache: 'none' })
      .catch(() => {
        /* A worker is a bonus. The app works without one. */
      });
  }

  /* ---- shared stack ------------------------------------------------------ */

  let stack = null;

  function getStack() {
    if (stack && document.body.contains(stack)) return stack;

    stack = document.createElement('div');
    stack.className = 'pwa-stack ' +
      (document.body.classList.contains('app-page') ? 'pwa-stack--app' : 'pwa-stack--landing');
    document.body.append(stack);
    return stack;
  }

  function remove(node) {
    if (!node) return;
    node.classList.add('is-out');
    window.setTimeout(() => node.remove(), 220);
  }

  /* ---- 1. install -------------------------------------------------------- */

  const isInstalled = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.navigator.standalone === true;

  /* Opening Blumi as an installed app is the Install quest. It pays once. */
  if (isInstalled()) window.BlumiRewards?.quest('install');

  let deferredPrompt = null;
  let installButton = null;

  function hideInstall() {
    if (installButton) remove(installButton);
    installButton = null;
  }

  function showInstall() {
    if (isInstalled() || installButton) return;
    if (read(INSTALL_KEY) === 'dismissed') return;

    installButton = document.createElement('button');
    installButton.type = 'button';
    installButton.className = 'pwa-pill';
    installButton.setAttribute('data-pwa', 'install');
    installButton.innerHTML = '<span class="pwa-pill__ring" aria-hidden="true"></span>Install Blumi';

    installButton.addEventListener('click', async () => {
      if (!deferredPrompt) {
        hideInstall();
        return;
      }

      installButton.disabled = true;
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        write(INSTALL_KEY, choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed');
      } catch (error) {
        write(INSTALL_KEY, 'dismissed');
      }
      deferredPrompt = null;
      hideInstall();
    });

    getStack().append(installButton);
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    showInstall();
  });

  window.addEventListener('appinstalled', () => {
    write(INSTALL_KEY, 'accepted');
    deferredPrompt = null;
    hideInstall();
    window.BlumiRewards?.quest('install');
  });

  window.matchMedia('(display-mode: standalone)').addEventListener?.('change', (event) => {
    if (event.matches) hideInstall();
  });

  /* ---- 2. the morning note ----------------------------------------------- */

  function notifySupported() {
    return 'Notification' in window;
  }

  function noteLine(text, kind) {
    const line = document.createElement('p');
    line.className = 'pwa-note';
    if (kind) line.setAttribute('data-kind', kind);
    line.textContent = text;
    return line;
  }

  let scheduledFor = 0;

  function scheduleMorningNote() {
    if (!notifySupported() || Notification.permission !== 'granted') return;
    if (read(PREF_KEY) !== 'on') return;
    if (read(LAST_KEY) === dayKey()) return;

    const target = new Date(dayStart());
    target.setHours(NOTICE_AT.hours, NOTICE_AT.minutes, 0, 0);
    if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);

    /* One timer only, even if the tab is shown again. */
    if (scheduledFor === target.getTime()) return;
    scheduledFor = target.getTime();

    const delay = Math.min(target.getTime() - Date.now(), 24 * 60 * 60 * 1000);

    window.setTimeout(() => {
      if (read(PREF_KEY) !== 'on') return;
      if (read(LAST_KEY) === dayKey()) return;
      try {
        new Notification('Your plan for today', {
          body: 'Open Blumi to see the order for today.',
          icon: 'assets/icon.svg',
          badge: 'assets/favicon.svg',
          tag: 'blumi-morning'
        });
        write(LAST_KEY, dayKey());
      } catch (error) {
        /* Some browsers only allow a notification from a worker. */
      }
    }, delay);
  }

  function askCard() {
    if (!notifySupported()) return;
    if (Notification.permission !== 'default') return;
    if (read(NOTICE_KEY)) return;

    const card = document.createElement('div');
    card.className = 'pwa-card';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'One note in the morning');

    const head = document.createElement('div');
    head.className = 'pwa-card__head';

    const title = document.createElement('h2');
    title.textContent = 'One note in the morning';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'pwa-card__close';
    close.setAttribute('aria-label', 'Not now');
    close.textContent = '×';

    head.append(title, close);

    const body = document.createElement('p');
    body.className = 'pwa-card__body';
    body.textContent = 'Blumi can show one note at 09:00 about the plan for the day. It only fires while Blumi is open in a tab. There is no push server.';

    const actions = document.createElement('div');
    actions.className = 'pwa-card__actions';

    const turnOn = document.createElement('button');
    turnOn.type = 'button';
    turnOn.className = 'pwa-btn pwa-btn--dark';
    turnOn.textContent = 'Turn on';

    const notNow = document.createElement('button');
    notNow.type = 'button';
    notNow.className = 'pwa-btn';
    notNow.textContent = 'Not now';

    actions.append(turnOn, notNow);
    card.append(head, body, actions);

    function finish(message, kind) {
      write(NOTICE_KEY, new Date().toISOString());
      const line = message ? noteLine(message, kind) : null;
      card.replaceChildren();
      if (line) card.append(line);
      window.setTimeout(() => remove(card), message ? 4200 : 0);
    }

    turnOn.addEventListener('click', async () => {
      turnOn.disabled = true;
      let permission = 'denied';
      try {
        permission = await Notification.requestPermission();
      } catch (error) {
        permission = 'denied';
      }

      if (permission === 'granted') {
        write(PREF_KEY, 'on');
        finish('On. One note at 09:00 while Blumi is open in a tab.', 'ok');
        scheduleMorningNote();
      } else {
        write(PREF_KEY, 'off');
        finish('Your browser blocked notices. You can allow them in site settings.', 'error');
      }
    });

    const decline = () => {
      write(PREF_KEY, 'off');
      finish('', '');
    };

    notNow.addEventListener('click', decline);
    close.addEventListener('click', decline);

    getStack().append(card);
    window.setTimeout(() => card.classList.add('is-in'), 30);
  }

  /* ---- boot -------------------------------------------------------------- */

  function boot() {
    /* The Windows app has its own tray, startup and morning notes. */
    if (window.blumiDesktop) return;

    registerWorker();

    if (read(NOTICE_KEY)) {
      scheduleMorningNote();
      return;
    }

    /* Ask only inside the app, never a first-time visitor on the landing page. */
    /* One prompt at a time: while the cookie notice is up, ask on a later visit. */
    const consented = read('blumi-cookie-consent-v1');
    if (document.body.classList.contains('app-page') && consented) window.setTimeout(askCard, 1600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  /* A note already allowed in an earlier visit still needs its timer. */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && read(NOTICE_KEY)) scheduleMorningNote();
  });

  window.BlumiPwa = {
    reset() {
      [NOTICE_KEY, PREF_KEY, LAST_KEY, INSTALL_KEY].forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch (error) { /* private mode */ }
      });
    },
    schedule: scheduleMorningNote
  };
})();
