/* ==========================================================================
   Blumi — the app
   Reads the connected apps, asks plan-day for one plan, and shows one day.
   The plan-day edge function is the only backend.
   ========================================================================== */

import { mountAll } from './mascot.js';

const PLAN_KEY = 'blumi-plan-v2';
const LOCAL_TODO_KEY = 'blumi-local-todos-v1';
const DISMISS_KEY = 'blumi-dismissed-v1';
const DAY_END = '22:00';
const MOODS = ['idle', 'blink', 'wink', 'left', 'happy', 'think', 'sleep', 'wow'];

const DEMO = {
  date: 'Thursday, December 10',
  title: 'Send Priya your answer before lunch, then protect the afternoon for the proposal.',
  meta: '2 meetings · 3 to do · updated 10:20',
  rows: [
    { start: '09:30', end: '09:45', title: 'Team standup', why: 'Google Calendar', tone: 'light' },
    { start: '10:30', end: '11:00', title: 'Replies to Priya and Marcus', why: 'Both are waiting today', tone: 'peach' },
    { start: '13:00', end: '14:00', title: 'Design review', why: 'Google Calendar', tone: 'dark', join: 'https://meet.google.com/' },
    { start: '14:15', end: '15:45', title: 'Finish the proposal draft', why: 'Longest free stretch', tone: 'peach' }
  ],
  sources: ['Gmail 14 to check', 'Google Calendar 2 events', 'Google Tasks 1 tasks'],
  todos: [
    {
      id: 'demo-priya',
      kind: 'mail',
      eyebrow: 'I drafted the reply · Due today',
      title: 'Confirm Friday numbers with Priya',
      text: 'She needs the final figures before the 5pm send.',
      source: 'Gmail · Priya Shah',
      search: 'Confirm Friday numbers with Priya'
    },
    {
      id: 'demo-marcus',
      kind: 'calendar',
      eyebrow: "Don't forget to book this",
      title: 'Book the kickoff with Marcus',
      text: 'He proposed Monday at 11am.',
      source: 'Gmail · Marcus Lee · Mon, Dec 14, 11:00',
      search: 'Book the kickoff with Marcus'
    },
    {
      id: 'demo-draft',
      kind: 'task',
      eyebrow: '',
      title: 'Finish the proposal draft',
      text: '',
      source: 'Google Tasks'
    }
  ]
};

const APPS = [
  { id: 'google_calendar', name: 'Google Calendar', what: 'Meetings and the gaps between them', icon: 'i-calendar', group: 'Calendar' },
  { id: 'outlook', name: 'Microsoft 365', what: 'Outlook mail and calendar', icon: 'i-outlook', group: 'Calendar' },
  { id: 'google_tasks', name: 'Google Tasks', what: 'Due dates and unfinished work', icon: 'i-task', group: 'Tasks' },
  { id: 'clickup', name: 'ClickUp', what: 'Tasks, owners and dates', icon: 'i-clickup', group: 'Tasks' },
  { id: 'gmail', name: 'Gmail', what: 'Deadlines, requests and replies', icon: 'i-mail', group: 'Messages' },
  { id: 'slack', name: 'Slack', what: 'Asks, updates and promises in chat', icon: 'i-slack', group: 'Messages' },
  { id: 'teams', name: 'Microsoft Teams', what: 'Chats that need an answer', icon: 'i-teams', group: 'Messages' },
  { id: 'google_meet', name: 'Google Meet', what: 'Meet links from your calendar', icon: 'i-meet', group: 'Meetings' },
  { id: 'whatsapp_business', name: 'WhatsApp Business', what: 'Client messages and appointments', icon: 'i-whatsapp', group: 'Messages' }
];

const state = {
  preview: false,
  signedIn: false,
  sources: null,
  plan: null,
  busy: false,
  error: '',
  connections: null,
  connectError: '',
  connectNote: '',
  connectionsLoaded: false,
  view: 'home',
  localTodos: [],
  dismissed: new Set(),
  startedPlan: false
};

let refs = {};

/* ---- helpers ------------------------------------------------------------ */

const pad = (value) => String(value).padStart(2, '0');
const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const nowClock = () => {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
};
const toMinutes = (time) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''))) return null;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
};
const clockText = (minutes) => {
  if (!minutes) return '0 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};
const eventClock = (value) => {
  const text = String(value || '');
  if (!text.includes('T')) return '';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const signedIn = () => Boolean(window.Account && window.Account.signedIn);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (id) => document.getElementById(id);

function readStore(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value == null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) { /* private mode */ }
}

function readPlan(userId) {
  if (!userId) return null;
  const saved = readStore(PLAN_KEY, null);
  if (!saved || saved.date !== todayKey() || saved.userId !== userId) return null;
  if (!Array.isArray(saved.blocks)) return null;
  return saved;
}

function savePlan(plan) {
  writeStore(PLAN_KEY, plan);
}

function setMood(mood) {
  const face = document.querySelector('.sheet__face [data-mascot]');
  if (!face) return;
  MOODS.forEach((name) => face.classList.remove(`mood-${name}`));
  face.classList.add(`mood-${mood}`);
  face.dataset.mood = mood;
}

function setState(message, { error = false, actionLabel = '', onAction = null } = {}) {
  refs.dayState.hidden = !message;
  refs.dayState.replaceChildren();
  refs.dayState.classList.toggle('is-error', Boolean(error));

  if (!message) return;

  const text = document.createElement('span');
  text.textContent = message;
  refs.dayState.append(text);

  if (actionLabel && onAction) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'linkbtn';
    button.textContent = actionLabel;
    button.addEventListener('click', onAction);
    refs.dayState.append(button);
  }
}

function makeIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `assets/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

/* ---- planner ------------------------------------------------------------ */

async function callPlanDay(body) {
  const account = window.Account;
  if (!account) throw new Error('Sign-in did not load. Reload the page.');

  const config = account.config();
  const token = await account.token();
  if (!token) {
    const error = new Error('Please sign in again.');
    error.status = 401;
    throw error;
  }

  let response;
  try {
    response = await fetch(`${config.url}/functions/v1/plan-day`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new Error('Cannot reach the planner. Check your connection and try again.');
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || `The planner failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }

  return result;
}

async function loadSources() {
  if (!state.signedIn) return;

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  try {
    const result = await callPlanDay({
      action: 'day_sources',
      date: todayKey(),
      timeMin: start.toISOString(),
      timeMax: end.toISOString()
    });

    state.sources = {
      events: Array.isArray(result.events) ? result.events : [],
      tasks: Array.isArray(result.tasks) ? result.tasks : [],
      messages: Array.isArray(result.messages) ? result.messages : [],
      sources: Array.isArray(result.sources) ? result.sources : []
    };
    state.error = '';
  } catch (error) {
    if (error.status === 401) {
      window.location.replace('signin.html');
      return;
    }
    state.error = error.message || 'Could not read your apps.';
  }
}

function buildTasks() {
  const tasks = [];
  const seen = new Set();

  const add = (id, title, date, extra = {}) => {
    const key = String(id || '').trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    tasks.push({
      id: key,
      title: String(title || 'Untitled task').slice(0, 200),
      date: date || null,
      time: '',
      fixedTime: false,
      top: Boolean(extra.top),
      goal: '',
      source: String(extra.source || ''),
      from: String(extra.from || '')
    });
  };

  for (const task of (state.sources?.tasks || []).slice(0, 25)) {
    add(task.id, task.title, task.date, { source: task.source });
  }

  for (const message of (state.sources?.messages || []).slice(0, 15)) {
    add(
      `mail:${message.source || 'mail'}:${message.id}`,
      `${message.source || 'Message'} — ${message.title || 'No subject'}`,
      todayKey(),
      { source: message.source, from: message.from }
    );
  }

  return tasks.slice(0, 40);
}

async function makePlan({ silent = false } = {}) {
  if (!state.signedIn || state.busy) return;

  if (!state.sources) await loadSources();
  if (!state.sources) {
    render();
    return;
  }

  const tasks = buildTasks();
  const events = state.sources.events.slice(0, 100);

  if (!tasks.length && !events.length) {
    state.error = 'There is nothing to plan yet. Connect an app first.';
    render();
    return;
  }

  state.busy = true;
  state.error = '';
  if (!silent) {
    setMood('think');
    setState('Writing your day…', {});
  }
  renderControls();

  try {
    const date = todayKey();
    const result = await callPlanDay({
      tasks,
      events,
      now: nowClock(),
      dayEnd: DAY_END,
      date,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });

    if (!result || !Array.isArray(result.blocks)) {
      throw new Error('The planner did not return a schedule.');
    }

    state.plan = {
      userId: window.Account.user?.id,
      date,
      blocks: result.blocks
        .filter((block) => block && typeof block === 'object')
        .sort((a, b) => String(a.start || '').localeCompare(String(b.start || ''))),
      note: typeof result.note === 'string' ? result.note.trim() : '',
      plannedAt: nowClock(),
      taskCount: tasks.length,
      eventCount: events.length
    };

    savePlan(state.plan);
    setMood(state.plan.blocks.length ? 'happy' : 'idle');
  } catch (error) {
    if (error.status === 401) {
      window.location.replace('signin.html');
      return;
    }

    state.error = error.message || 'The plan could not be made.';
    setMood('wow');
  } finally {
    state.busy = false;
    render();
  }
}

/* ---- connections -------------------------------------------------------- */

async function loadConnections() {
  if (!state.signedIn) {
    state.connectNote = 'Sign in to connect your apps.';
    renderConnections();
    return;
  }

  state.connectError = '';
  state.connectNote = 'Checking your connections…';
  renderConnections();

  try {
    const result = await callPlanDay({ action: 'integration_status' });
    state.connections = Array.isArray(result.integrations) ? result.integrations : [];
    state.connectionsLoaded = true;
    state.connectNote = 'Read-only. Nothing is sent, moved or deleted.';
  } catch (error) {
    if (error.status === 401) {
      window.location.replace('signin.html');
      return;
    }
    state.connectError = error.message || 'Could not check your connections.';
    state.connectNote = state.connectError;
  }

  renderConnections();
}

async function connectProvider(provider, button) {
  const tab = window.open('about:blank', '_blank');

  if (!tab) {
    state.connectError = 'Allow pop-ups for Blumi, then try again.';
    renderConnections();
    return;
  }

  tab.opener = null;
  button.disabled = true;
  button.textContent = 'Connecting…';
  state.connectError = '';
  state.connectNote = 'Preparing the connection…';
  renderConnections();

  try {
    const result = await callPlanDay({ action: 'connect_integration', provider });

    if (result.connected) {
      tab.close();
      state.connectNote = 'This app is already connected.';
      await loadConnections();
      return;
    }

    if (!result.redirect_url) throw new Error('No authorization link was returned.');

    tab.location.replace(result.redirect_url);
    state.connectNote = 'Finish in the new tab, then click Refresh.';
    button.disabled = false;
    button.textContent = 'Connect';
    renderConnections();
  } catch (error) {
    if (!tab.closed) tab.close();
    if (error.status === 401) {
      window.location.replace('signin.html');
      return;
    }
    state.connectError = error.message || 'Could not start the connection.';
    state.connectNote = state.connectError;
    button.disabled = false;
    button.textContent = 'Try again';
    renderConnections();
  }
}

/* ---- view data ---------------------------------------------------------- */

function fixedEvents() {
  if (!state.sources || !Array.isArray(state.sources.events)) return [];

  return state.sources.events
    .slice(0, 24)
    .map((event) => {
      const rawStart = String(event.start || '');
      const allDay = Boolean(event.allDay) || /^\d{4}-\d{2}-\d{2}$/.test(rawStart);
      return {
        title: event.title || 'Calendar event',
        start: allDay ? '' : eventClock(event.start),
        end: allDay ? '' : eventClock(event.end),
        allDay,
        why: event.source || 'Google Calendar',
        join: event.link || '',
        fixed: true
      };
    })
    .filter((event) => event.allDay || event.start)
    .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
}

function sourceLabel(block) {
  const id = block.id == null ? '' : String(block.id);
  if (!id) return block.fixed ? 'Calendar' : 'Break';
  if (id.startsWith('mail:Gmail:')) return 'Gmail';
  if (id.startsWith('mail:Microsoft 365:')) return 'Microsoft 365';
  if (id.startsWith('mail:Slack:')) return 'Slack';
  if (id.startsWith('mail:Microsoft Teams:')) return 'Microsoft Teams';
  if (id.startsWith('mail:WhatsApp')) return 'WhatsApp';
  if (id.startsWith('mail:')) return 'Message';
  if (id.startsWith('gtask:')) return 'Google Tasks';
  if (id.startsWith('clickup:')) return 'ClickUp';
  return block.fixed ? 'Calendar' : 'Task';
}

function realRows() {
  if (!state.signedIn) return DEMO.rows;

  const planBlocks = state.plan && Array.isArray(state.plan.blocks) ? state.plan.blocks : [];
  const events = fixedEvents();

  if (!planBlocks.length && !events.length) return [];

  return [
    ...events.map((event) => ({ ...event, tone: 'light' })),
    ...planBlocks.map((block, index) => ({
      title: block.title || 'Scheduled activity',
      start: block.start || '',
      end: block.end || '',
      why: block.reason ? `${sourceLabel(block)} · ${block.reason}` : sourceLabel(block),
      tone: block.priority === 'now'
        ? 'dark'
        : block.priority === 'today'
          ? 'peach'
          : ['sage', 'brown'][index % 2],
      join: '',
      fixed: false
    }))
  ].sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
}

function isPreview() {
  if (state.preview) return true;
  if (!state.signedIn) return true;
  if (state.plan || state.busy) return false;
  return !(state.sources?.events?.length || state.sources?.tasks?.length || state.sources?.messages?.length);
}

function planTitle() {
  if (isPreview()) return DEMO.title;

  if (state.busy) return 'Writing your day, in order.';

  const note = state.plan?.note ? String(state.plan.note).trim() : '';
  if (note) return note.length > 180 ? `${note.slice(0, 177)}…` : note;

  if (state.plan?.blocks?.length) return 'Here is your day, in order.';
  return 'Your day, planned.';
}

function planMeta() {
  if (isPreview()) return DEMO.meta;

  const meetings = fixedEvents().filter((event) => !event.allDay).length;
  const todos = (state.sources?.tasks?.length || 0) + (state.sources?.messages?.length || 0);
  const updated = state.plan?.plannedAt || nowClock();

  const parts = [
    `${meetings} meeting${meetings === 1 ? '' : 's'}`,
    `${todos} to do`,
    `updated ${updated}`
  ];

  return parts.join(' · ');
}

function planDate() {
  if (state.preview) return DEMO.date;
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });
}

function todoItems() {
  const tasks = state.sources?.tasks || [];
  const messages = state.sources?.messages || [];
  const items = [];

  if (isPreview()) {
    const local = state.localTodos.map((todo) => ({
      id: todo.id,
      kind: 'task',
      eyebrow: 'Added by you',
      title: todo.title,
      text: '',
      source: 'This browser'
    }));

    return [...DEMO.todos, ...local].filter((item) => !state.dismissed.has(item.id));
  }

  for (const message of messages.slice(0, 6)) {
    const source = message.source || 'Message';
    items.push({
      id: `mail:${source}:${message.id}`,
      kind: 'mail',
      eyebrow: `Waiting on you · ${source}`,
      title: message.title || 'No subject',
      text: message.from ? `From ${message.from}` : '',
      source,
      search: message.title || ''
    });
  }

  for (const task of tasks.slice(0, 4)) {
    items.push({
      id: String(task.id || task.title),
      kind: 'task',
      eyebrow: task.date === todayKey() ? 'Due today' : 'Open task',
      title: task.title || 'Untitled task',
      text: '',
      source: task.source || 'Google Tasks'
    });
  }

  for (const local of state.localTodos) {
    items.push({
      id: local.id,
      kind: 'task',
      eyebrow: 'Added by you',
      title: local.title,
      text: '',
      source: 'This browser'
    });
  }

  return items.filter((item) => !state.dismissed.has(item.id));
}

/* ---- render ------------------------------------------------------------- */

function renderHead() {
  refs.dayDate.textContent = planDate();
  refs.dayTitle.textContent = planTitle();
  refs.dayMeta.textContent = planMeta();
}

function renderBar(rows) {
  refs.dayBar.replaceChildren();

  const usable = rows.length ? rows : DEMO.rows;

  usable.forEach((row, index) => {
    const start = toMinutes(row.start);
    const end = toMinutes(row.end);
    const duration = start != null && end != null && end > start ? end - start : 45;
    const segment = document.createElement('i');
    segment.className = `is-${row.tone || ['light', 'peach', 'dark', 'sage'][index % 4]}`;
    segment.style.flexGrow = String(Math.max(duration, 12));
    segment.style.flexBasis = '0';
    refs.dayBar.append(segment);
  });
}

function renderPlan(rows) {
  refs.planList.replaceChildren();

  if (state.busy && !rows.length) {
    const item = document.createElement('li');
    item.className = 'plan__row';
          item.innerHTML = '<span class="plan__time">—</span><span class="plan__rail"></span><div class="plan__body"><p class="plan__title">Reading your day…</p><p class="plan__why">Calendar, tasks and mail.</p></div>';
    refs.planList.append(item);
    return;
  }

  if (!rows.length) {
    const item = document.createElement('li');
    item.className = 'plan__row';
    item.innerHTML = '<span class="plan__time">—</span><span class="plan__rail"></span><div class="plan__body"><p class="plan__title">Nothing planned yet.</p><p class="plan__why">Connect an app, then refresh.</p></div>';
    refs.planList.append(item);
    return;
  }

  rows.forEach((row) => {
    const item = document.createElement('li');
    item.className = 'plan__row';
    item.dataset.tone = row.tone || 'sage';

    const time = document.createElement('span');
    time.className = 'plan__time';
    time.textContent = row.allDay ? 'All day' : row.start || '—';
    if (row.end && !row.allDay) {
      const sub = document.createElement('small');
      sub.textContent = row.end;
      time.append(sub);
    }

    const rail = document.createElement('span');
    rail.className = 'plan__rail';
    rail.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    body.className = 'plan__body';

    const title = document.createElement('p');
    title.className = 'plan__title';
    title.textContent = row.title;

    const why = document.createElement('p');
    why.className = 'plan__why';
    why.textContent = row.why || '';

    body.append(title);
    if (row.why) body.append(why);

    item.append(time, rail, body);

    if (row.join) {
      const join = document.createElement('a');
      join.className = 'pill plan__join';
      join.href = row.join;
      join.target = '_blank';
      join.rel = 'noreferrer noopener';
      join.append(makeIcon('i-video'));
      const label = document.createElement('span');
      label.textContent = 'Join';
      join.append(label);
      item.append(join);
    }

    refs.planList.append(item);
  });
}

function renderSources() {
  refs.sources.replaceChildren();

  if (isPreview()) {
    DEMO.sources.forEach((text) => {
      const span = document.createElement('span');
      const dot = document.createElement('i');
      dot.className = 'dot';
      span.append(dot, document.createTextNode(text));
      refs.sources.append(span);
    });
    return;
  }

  if (!state.sources) {
    const span = document.createElement('span');
    span.textContent = 'No apps read yet.';
    refs.sources.append(span);
    return;
  }

  const counts = new Map();
  const add = (source, kind) => {
    const name = source || 'App';
    const entry = counts.get(name) || { events: 0, tasks: 0, messages: 0 };
    entry[kind] += 1;
    counts.set(name, entry);
  };

  state.sources.events.forEach((event) => add(event.source, 'events'));
  state.sources.tasks.forEach((task) => add(task.source, 'tasks'));
  state.sources.messages.forEach((message) => add(message.source, 'messages'));

  const labels = [...counts.entries()].map(([name, count]) => {
    const parts = [];
    if (count.events) parts.push(`${count.events} event${count.events === 1 ? '' : 's'}`);
    if (count.tasks) parts.push(`${count.tasks} task${count.tasks === 1 ? '' : 's'}`);
    if (count.messages) parts.push(`${count.messages} to check`);
    return `${name} ${parts.join(' · ')}`;
  });

  if (!labels.length) {
    const failed = state.sources.sources.filter((source) => !source.ok).map((source) => source.name);
    const notes = state.sources.sources.filter((source) => source.ok && source.detail).map((source) => `${source.name}: ${source.detail}`);
    const span = document.createElement('span');
    span.textContent = failed.length
      ? `${failed.join(', ')} could not be read.`
      : notes.length
        ? notes.join(' · ')
        : 'No items in your connected apps today.';
    refs.sources.append(span);
    return;
  }

  labels.forEach((text) => {
    const span = document.createElement('span');
    const dot = document.createElement('i');
    dot.className = 'dot';
    span.append(dot, document.createTextNode(text));
    refs.sources.append(span);
  });
}

function openMail(title) {
  return `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(String(title || '').trim())}`;
}

function renderTodos() {
  refs.todoList.replaceChildren();
  const items = todoItems().slice(0, 8);

  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'todo__empty';
    empty.textContent = state.signedIn
      ? 'Nothing waiting. Your connected apps are clear.'
      : 'Sign in to see the mail and tasks that need you.';
    refs.todoList.append(empty);
    return;
  }

  items.forEach((data) => {
    const item = document.createElement('li');
    item.className = 'todo';

    const icon = document.createElement('span');
    icon.className = 'todo__icon';
    if (data.kind === 'task') {
      const check = document.createElement('i');
      check.className = 'todo__check';
      icon.append(check);
    } else {
      icon.append(makeIcon(data.kind === 'calendar' ? 'i-calendar' : 'i-mail'));
    }

    const body = document.createElement('div');
    body.className = 'todo__body';

    if (data.eyebrow) {
      const eyebrow = document.createElement('p');
      eyebrow.className = 'todo__eyebrow';
      eyebrow.textContent = data.eyebrow;
      body.append(eyebrow);
    }

    const title = document.createElement('p');
    title.className = 'todo__title';
    title.textContent = data.title;
    body.append(title);

    if (data.text) {
      const text = document.createElement('p');
      text.className = 'todo__text';
      text.textContent = data.text;
      body.append(text);
    }

    if (data.source) {
      const source = document.createElement('p');
      source.className = 'todo__source';
      source.textContent = data.source;
      body.append(source);
    }

    const actions = document.createElement('div');
    actions.className = 'todo__actions';

    if (data.kind === 'mail' && /gmail|microsoft 365|outlook/i.test(data.source || '')) {
      const open = document.createElement('a');
      open.className = 'pill pill--dark';
      open.href = openMail(data.search || data.title);
      open.target = '_blank';
      open.rel = 'noreferrer noopener';
      open.textContent = 'Open email';
      actions.append(open);
    }

    const dismiss = document.createElement('button');
    dismiss.className = 'pill';
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => dismissTodo(data.id));
    actions.append(dismiss);

    body.append(actions);
    item.append(icon, body);
    refs.todoList.append(item);
  });
}

function renderControls() {
  refs.refreshBtn.disabled = state.busy;
  refs.planAgainBtn.disabled = state.busy || !state.signedIn;
  refs.planAgainBtn.textContent = state.busy ? 'Planning…' : 'Plan again';

  if (state.busy) {
    refs.refreshBtn.querySelector('span').textContent = 'Working…';
  } else {
    refs.refreshBtn.querySelector('span').textContent = 'Refresh';
  }
}

function render() {
  renderHead();
  const rows = realRows();
  renderBar(rows);
  renderPlan(rows);
  renderSources();
  renderTodos();
  renderControls();
}

function dismissTodo(id) {
  if (!id) return;
  state.dismissed.add(String(id));
  writeStore(DISMISS_KEY, [...state.dismissed]);
  renderTodos();
}

/* ---- connections view --------------------------------------------------- */

function renderConnections() {
  refs.connectList.replaceChildren();

  if (!state.signedIn) {
    const note = document.createElement('li');
    note.className = 'todo__empty';
    note.textContent = 'Sign in to connect your apps.';
    refs.connectList.append(note);
    refs.connectNote.textContent = state.connectNote;
    return;
  }

  const list = Array.isArray(state.connections) ? state.connections : [];

  APPS.forEach((app) => {
    const info = list.find((item) => item.id === app.id);
    const row = document.createElement('li');
    row.className = 'connect-row';

    const icon = document.createElement('span');
    icon.className = 'connect-row__icon';
    icon.append(makeIcon(app.icon));

    const copy = document.createElement('div');
    const name = document.createElement('strong');
    name.className = 'connect-row__name';
    name.textContent = app.name;
    const what = document.createElement('span');
    what.className = 'connect-row__what';
    what.textContent = app.what;
    copy.append(name, what);

    let label = 'Not connected';
    let action = 'Connect';
    let disabled = false;
    let ok = false;

    if (!state.connectionsLoaded) {
      label = 'Checking…';
      action = 'Checking…';
      disabled = true;
    } else if (!info) {
      label = 'Unavailable';
      action = 'Unavailable';
      disabled = true;
    } else if (info.error) {
      label = 'Unavailable';
      action = 'Unavailable';
      disabled = true;
    } else if (!info.configured) {
      label = 'Setup needed';
      action = 'Setup needed';
      disabled = true;
    } else if (info.connected) {
      label = 'Connected';
      action = 'Connected';
      disabled = true;
      ok = true;
    }

    const status = document.createElement('span');
    status.className = 'connect-row__state' + (ok ? ' is-ok' : '');
    status.textContent = label;

    const button = document.createElement('button');
    button.className = 'pill' + (disabled ? ' pill--outline' : '');
    button.type = 'button';
    button.textContent = action;
    button.disabled = disabled;
    if (!disabled) {
      button.addEventListener('click', () => connectProvider(app.id, button));
    }

    row.append(icon, copy, status, button);
    refs.connectList.append(row);
  });

  refs.connectNote.textContent = state.connectError || state.connectNote;
  refs.connectNote.classList.toggle('is-error', Boolean(state.connectError));
}

/* ---- views -------------------------------------------------------------- */

function setView(name) {
  state.view = name;

  refs.views.forEach((view) => {
    view.hidden = view.id !== `view${name[0].toUpperCase()}${name.slice(1)}`;
  });

  document.querySelectorAll('[data-view]').forEach((button) => {
    if (button.closest('.account__row')) return;
    const active = button.dataset.view === name;
    button.classList.toggle('is-active', active);
    if (active) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });

  if (name === 'connections' && !state.connectionsLoaded) loadConnections();
  if (name === 'account') renderAccount();
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function renderAccount() {
  const email = window.Account?.user?.email || 'Signed in';
  refs.accountEmail.textContent = state.signedIn
    ? `${email} · two AI plans a day`
    : 'Preview mode. Sign in to see your own day.';
}

/* ---- auth --------------------------------------------------------------- */

async function hasSubscription() {
  try {
    const account = window.Account;
    if (!account) return true;

    const config = account.config();
    const token = await account.token();
    if (!token) return false;

    const url = `${config.url}/rest/v1/subscriptions` +
      `?select=status,current_period_end` +
      `&user_id=eq.${encodeURIComponent(account.user.id)}`;

    const response = await fetch(url, {
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) return true;

    const rows = await response.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return false;
    if (!['active', 'trialing'].includes(row.status)) return false;
    if (!row.current_period_end) return true;
    return new Date(row.current_period_end).getTime() > Date.now();
  } catch (error) {
    console.warn('Could not check the membership:', error);
    return true;
  }
}

async function signOut() {
  refs.signOutBtn.disabled = true;
  try {
    if (window.Account) await window.Account.signOut();
  } catch (error) { /* drop the local session anyway */ }
  window.location.replace('signin.html');
}

/* ---- boot --------------------------------------------------------------- */

function bind() {
  refs.refreshBtn.addEventListener('click', async () => {
    if (!state.signedIn) {
      window.location.href = 'signin.html';
      return;
    }

    state.busy = true;
    setMood('think');
    renderControls();
    await loadSources();
    state.busy = false;

    if (!state.plan && (state.sources?.events?.length || state.sources?.tasks?.length || state.sources?.messages?.length)) {
      await makePlan({ silent: true });
    } else {
      render();
    }
  });

  refs.planAgainBtn.addEventListener('click', () => {
    if (!state.signedIn) {
      window.location.href = 'signin.html';
      return;
    }
    makePlan();
  });

  refs.signOutBtn.addEventListener('click', signOut);
  refs.connectionsRefresh.addEventListener('click', loadConnections);

  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });

  refs.todoForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = refs.todoInput.value.trim();
    if (!value) {
      refs.todoInput.focus();
      return;
    }

    state.localTodos.push({
      id: `local:${Date.now()}`,
      title: value.slice(0, 160),
      date: todayKey()
    });
    writeStore(LOCAL_TODO_KEY, state.localTodos);
    refs.todoInput.value = '';
    renderTodos();
    refs.todoFine.textContent = 'Saved in this browser. Blumi did not add it to Google Tasks.';
  });

  refs.todoInput.addEventListener('input', () => {
    refs.todoFine.textContent = 'New to-dos stay in this browser.';
  });
}

async function boot() {
  state.preview = new URLSearchParams(location.search).has('preview');
  state.localTodos = readStore(LOCAL_TODO_KEY, []);
  state.dismissed = new Set(readStore(DISMISS_KEY, []));

  if (window.Account) {
    try {
      await window.Account.init();
    } catch (error) { /* the session check below handles it */ }
  }

  state.signedIn = signedIn();

  if (!state.signedIn && !state.preview) {
    window.location.replace('signin.html');
    return;
  }

  if (state.signedIn && !state.preview) {
    const active = await hasSubscription();
    if (!active) {
      window.location.replace('billing.html');
      return;
    }
  }

  mountAll();
  refs = {
    dayDate: el('dayDate'),
    dayTitle: el('dayTitle'),
    dayMeta: el('dayMeta'),
    dayState: el('dayState'),
    dayBar: el('dayBar'),
    planList: el('planList'),
    sources: el('sources'),
    refreshBtn: el('refreshBtn'),
    todoList: el('todoList'),
    todoForm: el('todoForm'),
    todoInput: el('todoInput'),
    todoFine: el('todoFine'),
    connectList: el('connectList'),
    connectNote: el('connectNote'),
    connectionsRefresh: el('connectionsRefresh'),
    accountEmail: el('accountEmail'),
    planAgainBtn: el('planAgainBtn'),
    signOutBtn: el('signOutBtn'),
    views: [el('viewHome'), el('viewConnections'), el('viewAccount')]
  };

  if (state.preview) {
    document.body.dataset.preview = 'true';
    state.plan = null;
    state.sources = null;
    setState('Preview mode. Sign in to read your own calendar, mail and tasks.');
  } else {
    state.plan = readPlan(window.Account?.user?.id);
    setMood('think');
    setState('Reading your apps…');
  }

  render();
  bind();
  setMood(state.signedIn ? 'idle' : 'idle');

  if (location.hash === '#connections') setView('connections');
  if (location.hash === '#account') setView('account');

  if (state.signedIn) {
    state.busy = true;
    renderControls();
    await loadSources();
    state.busy = false;

    if (!state.plan) {
      const hasItems = Boolean(
        state.sources?.events?.length ||
        state.sources?.tasks?.length ||
        state.sources?.messages?.length
      );

      if (hasItems) {
        await makePlan({ silent: true });
        if (state.plan) setState('');
        else if (state.error) setState(state.error, { error: true });
      } else if (state.error) {
        setMood('wow');
        setState(state.error, { error: true });
      } else {
        setMood('idle');
        setState(
          'A sample day. Connect Calendar, Gmail or Tasks to read your own.',
          { actionLabel: 'Connect apps', onAction: () => setView('connections') }
        );
      }
    } else {
      setMood('happy');
      setState('');
    }

    render();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
