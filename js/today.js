/* ==========================================================================
   Blumi — the app
   Reads the connected apps, asks plan-day for one plan, and shows one day.
   The plan-day edge function is the only backend.
   ========================================================================== */

import { mountAll } from './mascot.js';

const PLAN_KEY = 'blumi-plan-v3';
const LOCAL_TODO_KEY = 'blumi-local-todos-v1';
const DISMISS_KEY = 'blumi-dismissed-v1';
const HISTORY_KEY = 'blumi-plan-history-v1';
const HISTORY_DAYS = 21;
const TOAST_MS = 6000;
const DAY_END = '23:59';
const PLANNER_VERSION = 4;
const SYNC_OWNER_KEY = 'blumi-sync-owner-v1';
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
  sources: ['Gmail 14 to check', 'Google Calendar 2 events', 'Google Tasks 1 task'],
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
let pendingPlanNow = false;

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
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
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
  saveHistory(plan);
}

/* ---- plan history (this browser only) ---------------------------------- */

function readHistory() {
  const saved = readStore(HISTORY_KEY, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return saved;
}

function saveHistory(plan) {
  if (!plan || !plan.date || !Array.isArray(plan.blocks)) return;

  const history = readHistory();
  history[plan.date] = {
    title: plan.title || plan.note || '',
    note: plan.note || '',
    blocks: plan.blocks.map((block) => ({ ...block })),
    plannedAt: plan.plannedAt || nowClock(),
    editedAt: plan.editedAt || '',
    taskCount: plan.taskCount || 0,
    eventCount: plan.eventCount || 0
  };

  const keys = Object.keys(history).sort().slice(-HISTORY_DAYS);
  const kept = {};
  keys.forEach((key) => {
    kept[key] = history[key];
  });

  writeStore(HISTORY_KEY, kept);
}

function historyFor(dateKey) {
  if (!dateKey) return null;
  const entry = readHistory()[dateKey];
  return entry && Array.isArray(entry.blocks) ? entry : null;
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
      from: String(extra.from || ''),
      detail: String(extra.detail || '').slice(0, 500),
      received: extra.received || null,
      self: Boolean(extra.self)
    });
  };

  for (const task of (state.sources?.tasks || []).slice(0, 25)) {
    add(task.id, task.title, task.date, { source: task.source });
  }

  /* Take turns between apps, so one busy inbox cannot crowd out the rest. */
  const bySource = new Map();
  for (const message of state.sources?.messages || []) {
    if (!bySource.has(message.source)) bySource.set(message.source, []);
    bySource.get(message.source).push(message);
  }
  const queues = [...bySource.values()];
  const mixed = [];
  while (queues.some((queue) => queue.length)) {
    for (const queue of queues) {
      if (queue.length) mixed.push(queue.shift());
    }
  }

  for (const message of mixed.slice(0, 15)) {
    add(
      `mail:${message.source || 'mail'}:${message.id}`,
      `${message.source || 'Message'} — ${message.title || 'No subject'}`,
      todayKey(),
      { source: message.source, from: message.from, detail: message.snippet, received: message.received, self: message.self }
    );
  }

  return tasks.slice(0, 40);
}

/* What a plan was made from. A new message or a moved meeting changes it. */
function signature(tasks, events) {
  return [
    ...tasks.map((task) => task.id),
    ...events.map((event) => `${event.id}@${event.start}`)
  ];
}

function hasNewItems() {
  const seen = new Set(state.plan?.seen || []);
  const events = (state.sources?.events || []).slice(0, 100);
  return signature(buildTasks(), events).some((key) => !seen.has(key));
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
      actions: Array.isArray(result.actions) ? result.actions : [],
      seen: signature(tasks, events),
      plannedAt: nowClock(),
      taskCount: tasks.length,
      eventCount: events.length
    };

    savePlan(state.plan);
    if (result.version !== PLANNER_VERSION) {
      state.error = 'The planner on Supabase is still the old one. Deploy the plan-day function.';
    }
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
      why: `${sourceLabel(block)}${block.reason ? ` · ${block.reason}` : ''}${block.movedByUser ? ' · moved by you' : ''}`,
      tone: block.priority === 'now'
        ? 'dark'
        : block.priority === 'today'
          ? 'peach'
          : ['sage', 'brown'][index % 2],
      join: '',
      fixed: false,
      blockIndex: index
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

  /* Only mail the planner says needs something from you. */
  const actions = new Map((state.plan?.actions || []).map((action) => [action.id, action.title]));
  const keyOf = (message) => `mail:${message.source || 'mail'}:${message.id}`;

  for (const message of messages.filter((entry) => actions.has(keyOf(entry))).slice(0, 6)) {
    const source = message.source || 'Message';
    items.push({
      id: `mail:${source}:${message.id}`,
      kind: 'mail',
      eyebrow: `Waiting on you · ${source}`,
      title: actions.get(keyOf(message)) || message.title || 'No subject',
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

/* ---- week --------------------------------------------------------------- */

const SAMPLE_WEEK = [
  {
    note: 'Send the answer, then protect the afternoon.',
    blocks: [
      { start: '09:30', end: '09:45', title: 'Team standup' },
      { start: '10:30', end: '11:00', title: 'Replies to Priya and Marcus' },
      { start: '13:00', end: '14:00', title: 'Design review' }
    ]
  },
  {
    note: 'Clear the replies before the draft.',
    blocks: [
      { start: '09:00', end: '10:00', title: 'Proposal draft' },
      { start: '11:30', end: '12:00', title: 'Kickoff with Marcus' },
      { start: '16:00', end: '16:20', title: 'Close the day' }
    ]
  },
  {
    note: 'One long block, no meetings.',
    blocks: [
      { start: '09:00', end: '11:30', title: 'Deep work — Q1 numbers' },
      { start: '13:00', end: '13:45', title: 'Inbox, once' }
    ]
  },
  {
    note: 'Two calls, so the writing waits.',
    blocks: [
      { start: '10:00', end: '10:30', title: 'Client call' },
      { start: '14:00', end: '15:00', title: 'Planning with Sam' },
      { start: '15:30', end: '16:30', title: 'Notes and follow-ups' }
    ]
  },
  {
    note: 'Finish the deck before the review.',
    blocks: [
      { start: '08:30', end: '10:00', title: 'Deck, final pass' },
      { start: '11:00', end: '12:00', title: 'Review with the team' }
    ]
  },
  {
    note: 'A short day.',
    blocks: [
      { start: '09:30', end: '10:00', title: 'Standup' },
      { start: '10:15', end: '12:00', title: 'Proposal, first pass' }
    ]
  },
  {
    note: 'Nothing planned. A real day off.',
    blocks: []
  }
];

function weekDates() {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(base);
    date.setDate(base.getDate() + i);
    days.push(date);
  }
  return days;
}

const dateKeyOf = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function weekEntry(key, index) {
  if (isPreview()) {
    const sample = SAMPLE_WEEK[index] || { note: '', blocks: [] };
    return { blocks: sample.blocks, note: sample.note, plannedAt: '', sample: true };
  }

  if (state.plan && state.plan.date === key && Array.isArray(state.plan.blocks)) {
    return {
      blocks: state.plan.blocks,
      note: state.plan.note || '',
      plannedAt: state.plan.plannedAt || '',
      sample: false
    };
  }

  const saved = historyFor(key);
  if (saved) {
    return { blocks: saved.blocks, note: saved.note || '', plannedAt: saved.plannedAt || '', sample: false };
  }

  return { blocks: [], note: '', plannedAt: '', sample: false };
}

function renderWeek() {
  if (!refs.weekGrid) return;

  const today = todayKey();
  refs.weekGrid.replaceChildren();

  weekDates().forEach((date, index) => {
    const key = dateKeyOf(date);
    const entry = weekEntry(key, index);
    const isToday = key === today;
    const dayName = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const count = entry.blocks.length;

    const card = document.createElement('article');
    card.className = 'week-card'
      + (isToday ? ' is-today' : '')
      + (entry.sample ? ' is-sample' : '');
    card.setAttribute('aria-label', `${dayName}. ${count ? `${count} block${count === 1 ? '' : 's'}` : 'No plan saved'}.`);

    const head = document.createElement('header');
    head.className = 'week-card__head';

    const day = document.createElement('p');
    day.className = 'week-card__day';
    day.textContent = isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' });

    const stamp = document.createElement('p');
    stamp.className = 'week-card__date';
    stamp.textContent = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

    head.append(day, stamp);
    card.append(head);

    if (count) {
      const list = document.createElement('ol');
      list.className = 'week-card__list';

      entry.blocks.slice(0, 3).forEach((block) => {
        const item = document.createElement('li');
        item.className = 'week-card__block';

        const time = document.createElement('span');
        time.className = 'week-card__time';
        time.textContent = block.start || '—';

        const title = document.createElement('span');
        title.className = 'week-card__title';
        title.textContent = block.title || 'Block';

        item.append(time, title);
        list.append(item);
      });

      card.append(list);

      if (count > 3) {
        const more = document.createElement('p');
        more.className = 'week-card__more';
        more.textContent = `+${count - 3} more`;
        card.append(more);
      }
    } else {
      const empty = document.createElement('p');
      empty.className = 'week-card__empty';
      empty.textContent = isToday ? 'No plan yet today.' : 'No plan saved.';
      card.append(empty);
    }

    const foot = document.createElement('p');
    foot.className = 'week-card__foot';
    if (entry.sample) foot.textContent = 'Sample day';
    else if (count) foot.textContent = entry.plannedAt ? `As saved · ${entry.plannedAt}` : 'As saved';
    else foot.textContent = 'Nothing saved';
    card.append(foot);

    refs.weekGrid.append(card);
  });

  if (refs.weekNote) {
    refs.weekNote.textContent = isPreview()
      ? 'Sample week. Sign in and Blumi saves each day here as it makes the plan.'
      : `Blumi saves each plan in this browser, up to ${HISTORY_DAYS} days. Days before you started stay empty. Times are your plan, not your calendar.`;
  }
}

function buildWeek() {
  const mainEl = document.querySelector('.app-main');
  if (!mainEl || document.getElementById('viewWeek')) return;

  const section = document.createElement('section');
  section.className = 'app-view';
  section.id = 'viewWeek';
  section.hidden = true;
  section.setAttribute('aria-labelledby', 'weekTitle');
  section.innerHTML = `
    <article class="sheet sheet--panel week">
      <header class="panel__head">
        <div>
          <p class="panel__kicker">Seven days</p>
          <h2 id="weekTitle">Week</h2>
          <p class="panel__lead">Today and the next six days. A day without a saved plan stays empty.</p>
        </div>
        <button class="pill" id="weekToday" type="button">Back to today</button>
      </header>
      <div class="week__scroll" id="weekGrid"></div>
      <p class="panel__note" id="weekNote"></p>
    </article>`;

  mainEl.append(section);

  const tabs = document.querySelector('.app-tabs');
  if (tabs && !tabs.querySelector('[data-view="week"]')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'app-tab';
    button.dataset.view = 'week';
    button.dataset.weekView = '';
    button.append(makeIcon('i-calendar'));
    const label = document.createElement('span');
    label.textContent = 'Week';
    button.append(label);
    tabs.append(button);
  }

  const dock = document.querySelector('.app-dock');
  if (dock && !dock.querySelector('[data-view="week"]')) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'dock__tab';
    tab.dataset.view = 'week';
    tab.dataset.weekView = '';
    tab.append(makeIcon('i-calendar'));
    const label = document.createElement('span');
    label.textContent = 'Week';
    tab.append(label);
    dock.append(tab);
  }

  const back = document.getElementById('weekToday');
  if (back) back.addEventListener('click', () => setView('home'));
}

function buildPlanHint() {
  if (!refs.planList) return null;

  const hint = document.createElement('p');
  hint.className = 'plan__hint';
  hint.id = 'planHint';
  refs.planList.after(hint);
  return hint;
}

function planHintText() {
  if (isPreview()) return 'Sample day. Sign in to change the order of your own plan.';
  if (coarsePointer()) {
    return 'Use the arrows on a block to change its time. This changes the plan on this device only, not your calendar.';
  }
  return 'Drag a block onto another to swap their times. Or focus a block and press Alt+Up or Alt+Down. This changes the plan on this device only, not your calendar.';
}

/* ---- move a block ------------------------------------------------------- */

function blockRows() {
  if (!refs.planList) return [];
  return Array.from(refs.planList.querySelectorAll('.plan__row'))
    .filter((row) => row.dataset.block != null && row.dataset.block !== '');
}

function focusBlock(index) {
  if (!refs.planList) return;
  const row = refs.planList.querySelector(`.plan__row[data-block="${index}"]`);
  if (row) row.focus();
}

function applyMove(from, to) {
  const plan = state.plan;

  if (!plan || !Array.isArray(plan.blocks)) {
    showToast('Sign in to change the order of your own day.');
    return;
  }

  const first = plan.blocks[from];
  const second = plan.blocks[to];
  if (!first || !second || !first.start || !second.start || from === to) return;

  const before = plan.blocks.map((block) => ({ ...block }));
  const start = first.start;
  const end = first.end;

  first.start = second.start;
  first.end = second.end;
  second.start = start;
  second.end = end;
  first.movedByUser = true;
  second.movedByUser = true;
  plan.editedAt = nowClock();

  savePlan(plan);
  render();
  focusBlock(from);

  showToast('Times swapped in your plan on this device. Your calendar is not changed.', {
    actionLabel: 'Undo',
    onAction: () => {
      plan.blocks = before;
      delete plan.editedAt;
      savePlan(plan);
      render();
      focusBlock(from);
    }
  });
}

function nudgeBlock(index, direction) {
  const rows = blockRows();
  const position = rows.findIndex((row) => Number(row.dataset.block) === index);
  if (position < 0) return;

  const next = rows[position + direction];
  if (!next) {
    showToast(direction < 0 ? 'This block is already first in the day.' : 'This block is already last in the day.');
    return;
  }

  applyMove(index, Number(next.dataset.block));
}

function buildMoveButtons(index) {
  const wrap = document.createElement('div');
  wrap.className = 'plan__move';

  const make = (label, direction, text) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plan__movebtn';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => nudgeBlock(index, direction));
    return button;
  };

  wrap.append(
    make('Move this block earlier', -1, '\u2191'),
    make('Move this block later', 1, '\u2193')
  );

  return wrap;
}

function bindPlanDrag() {
  if (!refs.planList) return;

  let dragIndex = null;

  const clearDrop = () => {
    refs.planList.querySelectorAll('.is-drop').forEach((row) => row.classList.remove('is-drop'));
  };

  const clearDrag = () => {
    dragIndex = null;
    clearDrop();
    refs.planList.querySelectorAll('.is-dragging').forEach((row) => row.classList.remove('is-dragging'));
  };

  refs.planList.addEventListener('dragstart', (event) => {
    const row = event.target.closest ? event.target.closest('.plan__row') : null;
    if (!row || row.draggable !== true) return;

    dragIndex = Number(row.dataset.block);
    row.classList.add('is-dragging');

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      try {
        event.dataTransfer.setData('text/plain', row.dataset.block);
      } catch (error) { /* some browsers block the data store */ }
    }
  });

  refs.planList.addEventListener('dragover', (event) => {
    if (dragIndex == null) return;
    const row = event.target.closest ? event.target.closest('.plan__row') : null;
    if (!row || !row.dataset.block || Number(row.dataset.block) === dragIndex) return;

    event.preventDefault();
    clearDrop();
    row.classList.add('is-drop');
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  });

  refs.planList.addEventListener('dragleave', (event) => {
    const row = event.target.closest ? event.target.closest('.plan__row') : null;
    if (row) row.classList.remove('is-drop');
  });

  refs.planList.addEventListener('drop', (event) => {
    if (dragIndex == null) return;

    const row = event.target.closest ? event.target.closest('.plan__row') : null;
    if (!row || !row.dataset.block) return;

    event.preventDefault();
    const target = Number(row.dataset.block);
    const from = dragIndex;
    clearDrag();

    if (target !== from) applyMove(from, target);
  });

  refs.planList.addEventListener('dragend', clearDrag);
}

/* ---- toast -------------------------------------------------------------- */

let toastParts = null;
let toastTimer = 0;

function ensureToast() {
  if (toastParts) return toastParts;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.hidden = true;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  const text = document.createElement('p');
  text.className = 'toast__text';

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'toast__action';
  action.hidden = true;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast__close';
  close.textContent = '\u00d7';
  close.setAttribute('aria-label', 'Close the message');

  const bar = document.createElement('span');
  bar.className = 'toast__bar';
  bar.setAttribute('aria-hidden', 'true');

  toast.append(text, action, close, bar);
  document.body.append(toast);

  close.addEventListener('click', () => hideToast());

  toastParts = { toast, text, action, close, bar };
  return toastParts;
}

function hideToast() {
  window.clearTimeout(toastTimer);
  if (!toastParts) return;

  toastParts.toast.classList.remove('is-in');
  toastParts.toast.hidden = true;
  toastParts.bar.classList.remove('is-running');
  toastParts.action.onclick = null;
}

function showToast(message, { actionLabel = '', onAction = null, ms = TOAST_MS } = {}) {
  const parts = ensureToast();
  window.clearTimeout(toastTimer);

  parts.text.textContent = message;

  if (actionLabel && onAction) {
    parts.action.hidden = false;
    parts.action.textContent = actionLabel;
    parts.action.onclick = () => {
      hideToast();
      onAction();
    };
  } else {
    parts.action.hidden = true;
    parts.action.onclick = null;
  }

  parts.toast.hidden = false;
  parts.toast.classList.add('is-in');

  parts.bar.style.setProperty('--toast-ms', `${ms}ms`);
  parts.bar.classList.remove('is-running');
  void parts.bar.offsetWidth;
  parts.bar.classList.add('is-running');

  toastTimer = window.setTimeout(() => hideToast(), ms);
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

  const current = nowClock();
  const nextRow = isPreview() ? null : rows.find((row) => row.start && row.start >= current);

  rows.forEach((row) => {
    const item = document.createElement('li');
    item.className = 'plan__row';
    item.dataset.tone = row.tone || 'sage';
    item.dataset.time = row.start || '';
    if (row === nextRow) item.classList.add('is-after-now');

    const movable = !isPreview() && row.blockIndex != null && Boolean(row.start);

    if (row.blockIndex != null) item.dataset.block = String(row.blockIndex);

    if (movable) {
      item.classList.add('is-movable');
      item.draggable = !coarsePointer();
      item.tabIndex = 0;
      item.addEventListener('keydown', (event) => {
        if (!event.altKey) return;
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        nudgeBlock(Number(item.dataset.block), event.key === 'ArrowUp' ? -1 : 1);
      });
    }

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

    if (movable && coarsePointer()) body.append(buildMoveButtons(Number(item.dataset.block)));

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
  refs.refreshBtn.classList.toggle('is-loading', state.busy);
  refs.refreshBtn.setAttribute('aria-busy', state.busy ? 'true' : 'false');
  refs.planAgainBtn.disabled = state.busy || !state.signedIn;
  refs.planAgainBtn.textContent = state.busy ? 'Planning…' : 'Plan again';

  if (state.busy) {
    refs.refreshBtn.querySelector('span').textContent = 'Working…';
  } else {
    refs.refreshBtn.querySelector('span').textContent = 'Refresh';
  }

  if (refs.planHint) refs.planHint.textContent = planHintText();
}

function announcePlan(rows) {
  const blocks = (rows || [])
    .filter((row) => row && !row.fixed)
    .map((row) => ({ start: row.start || '', end: row.end || '', title: row.title || '', why: row.why || '' }));

  window.dispatchEvent(new CustomEvent('blumi:plan', {
    detail: {
      date: todayKey(),
      sample: isPreview(),
      signedIn: state.signedIn,
      plannedAt: state.plan?.plannedAt || '',
      note: state.plan?.note || '',
      blocks
    }
  }));
}

function render() {
  renderHead();
  if (refs.dayTitle) refs.dayTitle.removeAttribute('aria-busy');
  const rows = realRows();
  renderBar(rows);
  renderPlan(rows);
  if (refs.planList) {
    refs.planList.setAttribute('aria-busy', 'false');
    refs.planList.removeAttribute('aria-busy');
  }
  renderSources();
  renderTodos();
  renderControls();
  renderWeek();
  announcePlan(rows);
}

function dismissTodo(id) {
  if (!id) return;

  const key = String(id);
  if (state.dismissed.has(key)) return;

  state.dismissed.add(key);
  writeStore(DISMISS_KEY, [...state.dismissed]);
  pushState();
  renderTodos();

  showToast('Dismissed. You can bring it back for a moment.', {
    actionLabel: 'Undo',
    onAction: () => {
      state.dismissed.delete(key);
      writeStore(DISMISS_KEY, [...state.dismissed]);
      pushState();
      renderTodos();
    }
  });
}

/* ---- connections view --------------------------------------------------- */

function renderConnections() {
  refs.connectList.replaceChildren();

  if (!state.signedIn) {
    const note = document.createElement('li');
    note.className = 'todo__empty';
    note.textContent = 'Sign in to connect your apps.';
    refs.connectList.append(note);
    /* The list already says it once, so the note stays quiet. */
    refs.connectNote.textContent = '';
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
      action = 'Disconnect';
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
      button.addEventListener('click', () => (ok
        ? disconnectProvider(app, button)
        : connectProvider(app.id, button)));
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

  const target = `view${name[0].toUpperCase()}${name.slice(1)}`;
  document.querySelectorAll('.app-view').forEach((view) => {
    view.hidden = view.id !== target;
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
  if (name === 'week') renderWeek();
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function renderAccount() {
  const email = window.Account?.user?.email || 'Signed in';
  refs.accountEmail.textContent = state.signedIn
    ? `${email} · free while we test`
    : 'Preview mode. Sign in to see your own day.';
}

/* ---- to-dos and dismissed items across devices -------------------------- */

let synced = false;

async function stateRequest(path, options = {}) {
  const account = window.Account;
  const config = account.config();
  const token = await account.token();
  if (!token) throw new Error('Signed out');

  const response = await fetch(`${config.url}/rest/v1/user_state${path}`, {
    ...options,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!response.ok) throw new Error(`Sync failed (${response.status})`);
  return response;
}

function keepLocal() {
  writeStore(LOCAL_TODO_KEY, state.localTodos);
  writeStore(DISMISS_KEY, [...state.dismissed]);
}

async function pushState() {
  if (!synced) return;
  try {
    await stateRequest('?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: window.Account.user.id,
        data: {
          todos: state.localTodos.slice(-100),
          dismissed: [...state.dismissed].slice(-500)
        },
        updated_at: new Date().toISOString()
      })
    });
  } catch (error) {
    console.warn(error.message);
  }
}

/* The first time on a device, what is here is merged with the account. After
   that the account copy wins, so an Undo on one device stays undone. */
async function pullState() {
  const userId = window.Account?.user?.id;
  if (!state.signedIn || !userId) return;

  const owner = readStore(SYNC_OWNER_KEY, null);
  if (owner && owner !== userId) {
    state.localTodos = [];
    state.dismissed = new Set();
    keepLocal();
  }

  try {
    const response = await stateRequest(`?select=data&user_id=eq.${encodeURIComponent(userId)}`);
    const saved = (await response.json())[0]?.data;
    synced = true;

    if (saved && owner === userId) {
      state.localTodos = saved.todos || [];
      state.dismissed = new Set(saved.dismissed || []);
    } else {
      const todos = new Map([...(saved?.todos || []), ...state.localTodos].map((todo) => [todo.id, todo]));
      state.localTodos = [...todos.values()];
      state.dismissed = new Set([...(saved?.dismissed || []), ...state.dismissed]);
      await pushState();
    }

    keepLocal();
    writeStore(SYNC_OWNER_KEY, userId);
    if (refs.todoFine) refs.todoFine.textContent = 'To-dos are saved to your account.';
  } catch (error) {
    /* The table is not set up, or the network is down: stay in this browser. */
    console.warn(error.message);
  }
}

/* ---- your data ---------------------------------------------------------- */

async function downloadData() {
  const button = el('exportBtn');
  button.disabled = true;
  try {
    const server = await callPlanDay({ action: 'export_data' });
    if (!server.account) throw new Error('Deploy the newest plan-day function first.');

    const file = new Blob([JSON.stringify({
      ...server,
      thisBrowser: {
        todos: state.localTodos,
        dismissed: [...state.dismissed],
        planHistory: readHistory()
      }
    }, null, 2)], { type: 'application/json' });

    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'blumi-my-data.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) {
    showToast(error.message || 'Could not download your data.');
  } finally {
    button.disabled = false;
  }
}

async function deleteAccount() {
  const typed = window.prompt(
    'This deletes your Blumi account and app connections. It cannot be undone. Type DELETE to confirm.'
  );
  if (typed !== 'DELETE') return;

  const button = el('deleteBtn');
  button.disabled = true;
  try {
    const result = await callPlanDay({ action: 'delete_account', confirm: 'DELETE' });
    if (!result.deleted) throw new Error('Deploy the newest plan-day function first.');

    Object.keys(localStorage)
      .filter((key) => /^(blumi|vayro)-/.test(key))
      .forEach((key) => localStorage.removeItem(key));
    window.location.replace('index.html');
  } catch (error) {
    showToast(error.message || 'Could not delete the account.');
    button.disabled = false;
  }
}

async function disconnectProvider(app, button) {
  if (!window.confirm(`Disconnect ${app.name}? Blumi will stop reading it.`)) return;

  button.disabled = true;
  try {
    const result = await callPlanDay({ action: 'disconnect_integration', provider: app.id });
    if (!result.disconnected) throw new Error('Deploy the newest plan-day function first.');
    state.sources = null;
    await loadConnections();
    await loadSources();
    render();
  } catch (error) {
    showToast(error.message || 'Could not disconnect.');
    button.disabled = false;
  }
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

    /* Plan again when something new has arrived since the last plan. */
    if (hasNewItems()) {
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
  el('exportBtn')?.addEventListener('click', downloadData);
  el('deleteBtn')?.addEventListener('click', deleteAccount);
  refs.connectionsRefresh.addEventListener('click', loadConnections);
  bindPlanDrag();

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
    pushState();
    refs.todoInput.value = '';
    renderTodos();
    refs.todoFine.textContent = `${synced ? 'Saved to your account' : 'Saved in this browser'}. Blumi did not add it to Google Tasks.`;
  });

  refs.todoInput.addEventListener('input', () => {
    refs.todoFine.textContent = synced ? 'New to-dos are saved to your account.' : 'New to-dos stay in this browser.';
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

  /* Payments are behind paymentsOn in js/config.js. While it is false, a
     signed-in person uses the app free and sees no membership row. */
  const paymentsOn = Boolean(window.VAYRO_CONFIG?.paymentsOn);
  const takesPayment = paymentsOn && Boolean((window.VAYRO_CONFIG?.stripePaymentLink || '').trim());

  if (!paymentsOn) {
    document.querySelector('a[href="billing.html"]')?.closest('.account__row')?.remove();
  }

  if (takesPayment && state.signedIn && !state.preview) {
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

  buildWeek();
  refs.weekGrid = el('weekGrid');
  refs.weekNote = el('weekNote');
  refs.planHint = buildPlanHint();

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
  if (location.hash === '#week') setView('week');

  if (state.signedIn) {
    await pullState();
    renderTodos();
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
    } else if (hasNewItems() && !state.plan.editedAt) {
      await makePlan({ silent: true });
      setState(state.error, { error: Boolean(state.error) });
    } else {
      setMood('happy');
      setState('');
    }

    render();
  }

  /* The Windows app can ask for a fresh plan, for example at 07:00. */
  if (pendingPlanNow) {
    pendingPlanNow = false;
    if (state.signedIn && !state.busy && !(state.plan && state.plan.date === todayKey() && state.plan.plannedAt)) {
      await makePlan({ silent: true });
    }
  }
}

window.addEventListener('blumi:plan-now', () => {
  if (!refs.dayState) {
    pendingPlanNow = true;
    return;
  }
  if (!state.signedIn) return;
  if (state.busy) {
    pendingPlanNow = true;
    return;
  }
  makePlan({ silent: true });
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}