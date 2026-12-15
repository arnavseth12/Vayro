/* ==========================================================================
   Blumi — one thing.
   A calm overlay that shows one task and counts down. No sound, no network,
   no saved state except the length you pick.
   window.BlumiFocus = { open(title, meta), close() }
   ========================================================================== */

const LEN_KEY = 'blumi-focus-length';
const NS = 'http://www.w3.org/2000/svg';
const LENGTHS = [25, 45, 90];
const RING_R = 74;
const RING_C = 2 * Math.PI * RING_R;

const state = {
  title: '',
  meta: '',
  len: 25,
  total: 0,
  ms: 0,
  endsAt: 0,
  running: false,
  done: false,
  timer: 0,
  opener: null
};

let ui = null;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function stroke(shapes) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  shapes.forEach(([tag, attrs]) => {
    const node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach((key) => node.setAttribute(key, String(attrs[key])));
    svg.append(node);
  });

  return svg;
}

const iconFocus = () => stroke([
  ['circle', { cx: 12, cy: 12, r: 8 }],
  ['circle', { cx: 12, cy: 12, r: 3 }]
]);

/* ---- length ------------------------------------------------------------- */

function readLen() {
  try {
    const saved = Number(localStorage.getItem(LEN_KEY));
    return LENGTHS.includes(saved) ? saved : 25;
  } catch (error) {
    return 25;
  }
}

function writeLen(value) {
  try {
    localStorage.setItem(LEN_KEY, String(value));
  } catch (error) { /* storage is off: the length lasts for this visit */ }
}

/* ---- build -------------------------------------------------------------- */

function build() {
  const veil = el('div', 'focus-veil');
  veil.hidden = true;
  veil.id = 'focusVeil';

  const card = el('div', 'focus-card bl-glass');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'focusTitle');
  card.setAttribute('aria-describedby', 'focusMeta');

  const eyebrow = el('p', 'focus-eyebrow', 'One thing');

  const title = el('h2', 'focus-title', 'One thing at a time');
  title.id = 'focusTitle';

  const meta = el('p', 'focus-meta', '');
  meta.id = 'focusMeta';

  const ring = el('div', 'focus-ring');

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 180 180');
  svg.setAttribute('aria-hidden', 'true');

  const track = document.createElementNS(NS, 'circle');
  track.setAttribute('class', 'focus-ring__track');
  track.setAttribute('cx', '90');
  track.setAttribute('cy', '90');
  track.setAttribute('r', String(RING_R));

  const bar = document.createElementNS(NS, 'circle');
  bar.setAttribute('class', 'focus-ring__bar');
  bar.setAttribute('cx', '90');
  bar.setAttribute('cy', '90');
  bar.setAttribute('r', String(RING_R));
  bar.setAttribute('stroke-dasharray', String(RING_C));
  bar.setAttribute('stroke-dashoffset', String(RING_C));
  bar.setAttribute('transform', 'rotate(-90 90 90)');

  svg.append(track, bar);

  const clock = el('div', 'focus-clock');
  const time = el('span', 'focus-time', '25:00');
  time.id = 'focusTime';
  const left = el('span', 'focus-left', 'minutes left');
  clock.append(time, left);

  ring.append(svg, clock);

  const lengths = el('div', 'focus-lengths');
  lengths.setAttribute('role', 'group');
  lengths.setAttribute('aria-label', 'Session length');

  const lengthButtons = LENGTHS.map((minutes) => {
    const button = el('button', 'focus-length', String(minutes));
    button.type = 'button';
    button.dataset.minutes = String(minutes);
    button.setAttribute('aria-label', `${minutes} minutes`);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => pickLength(minutes));
    lengths.append(button);
    return button;
  });

  const status = el('p', 'focus-status', 'That is one thing done.');
  status.hidden = true;
  status.id = 'focusStatus';

  const actions = el('div', 'focus-actions');

  const start = el('button', 'pill pill--dark focus-start', 'Start');
  start.type = 'button';
  start.id = 'focusStart';
  start.addEventListener('click', () => {
    if (state.done) reset();
    if (state.running) pause();
    else begin();
  });

  const leave = el('button', 'pill focus-leave', 'Leave');
  leave.type = 'button';
  leave.id = 'focusLeave';
  leave.addEventListener('click', () => close());

  actions.append(start, leave);

  const fine = el('p', 'focus-fine', 'No sound. The timer stops when you leave.');

  card.append(eyebrow, title, meta, ring, lengths, status, actions, fine);
  veil.append(card);
  document.body.append(veil);

  veil.addEventListener('click', (event) => {
    if (event.target === veil) close();
  });

  veil.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = Array.from(card.querySelectorAll('button')).filter((node) => !node.hidden);
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  ui = { veil, card, title, meta, time, left, bar, lengths, lengthButtons, status, start, leave, fine };
}

/* ---- clock -------------------------------------------------------------- */

function paint(ms) {
  if (!ui) return;

  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  ui.time.textContent = `${mm}:${ss}`;

  const share = state.total ? Math.max(0, Math.min(1, ms / state.total)) : 0;
  ui.bar.setAttribute('stroke-dashoffset', String(RING_C * (1 - share)));
  ui.left.textContent = state.done
    ? 'done'
    : state.running
      ? 'minutes left'
      : seconds === state.total / 1000 ? 'ready' : 'paused';
}

function clearClock() {
  if (state.timer) window.clearInterval(state.timer);
  state.timer = 0;
}

function begin() {
  if (!ui || state.running) return;

  if (!state.ms) state.ms = state.total;
  state.endsAt = Date.now() + state.ms;
  state.running = true;
  state.done = false;
  ui.start.textContent = 'Pause';
  ui.status.hidden = true;
  ui.lengths.hidden = false;
  ui.start.hidden = false;
  ui.leave.textContent = 'Leave';

  clearClock();
  state.timer = window.setInterval(tick, 200);
  tick();
}

function pause() {
  if (!state.running) return;

  state.ms = Math.max(0, state.endsAt - Date.now());
  state.running = false;
  clearClock();

  if (ui) ui.start.textContent = state.ms ? 'Resume' : 'Start';
  paint(state.ms);
}

function tick() {
  const left = state.endsAt - Date.now();

  if (left <= 0) {
    finish();
    return;
  }

  paint(left);
}

function finish() {
  clearClock();
  state.running = false;
  state.done = true;
  state.ms = 0;
  state.endsAt = 0;

  if (!ui) return;

  paint(0);
  ui.status.hidden = false;
  ui.lengths.hidden = true;
  ui.start.hidden = true;
  ui.leave.textContent = 'Done';
  ui.leave.focus();
}

function reset() {
  clearClock();
  state.running = false;
  state.done = false;
  state.total = state.len * 60 * 1000;
  state.ms = state.total;
  state.endsAt = 0;

  if (!ui) return;

  ui.lengths.hidden = false;
  ui.status.hidden = true;
  ui.start.hidden = false;
  ui.start.textContent = 'Start';
  ui.leave.textContent = 'Leave';
  ui.lengthButtons.forEach((button) => {
    button.setAttribute('aria-pressed', Number(button.dataset.minutes) === state.len ? 'true' : 'false');
  });
  paint(state.ms);
}

function pickLength(minutes) {
  state.len = minutes;
  writeLen(minutes);
  reset();
  if (ui) ui.start.focus();
}

/* ---- inert behind ------------------------------------------------------- */

function lock(on) {
  ['#appMain', '.app-nav', '.app-dock'].forEach((selector) => {
    const node = document.querySelector(selector);
    if (!node) return;
    if (on) node.setAttribute('inert', '');
    else node.removeAttribute('inert');
  });

  document.documentElement.classList.toggle('focus-lock', on);
}

/* ---- public ------------------------------------------------------------- */

function open(title, meta, opener) {
  if (!ui) build();

  state.title = String(title || '').trim() || 'One thing at a time';
  state.meta = String(meta || '').trim();
  state.opener = opener || document.activeElement;

  ui.title.textContent = state.title;
  ui.meta.textContent = state.meta;
  ui.meta.hidden = !state.meta;

  reset();
  ui.veil.hidden = false;
  lock(true);

  if (!reduced()) ui.card.classList.add('is-in');
  ui.start.focus();
}

function close() {
  if (!ui || ui.veil.hidden) return;

  clearClock();
  state.running = false;

  ui.veil.hidden = true;
  ui.card.classList.remove('is-in');
  lock(false);

  const back = state.opener;
  state.opener = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
}

window.BlumiFocus = { open, close };

/* ---- the second way in -------------------------------------------------- */

function firstRow() {
  const row = document.querySelector('#planList .plan__row');
  if (!row) return { title: '', meta: '' };

  const title = (row.querySelector('.plan__title')?.textContent || '').trim();
  const time = row.querySelector('.plan__time');
  const start = (time?.firstChild?.textContent || '').trim();
  const end = (time?.querySelector('small')?.textContent || '').trim();
  const clock = [start, end].filter(Boolean).join('–');
  const why = (row.querySelector('.plan__why')?.textContent || '').trim();

  return { title, meta: [clock, why].filter(Boolean).join(' · ') };
}

function mountPill() {
  const nav = document.querySelector('.app-nav');
  if (!nav) return;

  const button = el('button', 'pill app-focus');
  button.type = 'button';
  button.id = 'focusOpen';
  button.setAttribute('aria-label', 'Focus on one thing');
  button.setAttribute('aria-haspopup', 'dialog');

  const label = el('span', 'app-focus__label', 'Focus');
  button.append(iconFocus(), label);

  button.addEventListener('click', () => {
    const row = firstRow();
    open(row.title, row.meta, button);
  });

  const themeSwitch = nav.querySelector('.theme-switch');
  if (themeSwitch) nav.insertBefore(button, themeSwitch);
  else nav.append(button);

  const home = document.getElementById('viewHome');
  if (!home) return;

  const sync = () => { button.hidden = Boolean(home.hidden); };

  if ('MutationObserver' in window) {
    new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ['hidden'] });
  }

  sync();
}

if (document.querySelector('.app-main')) {
  build();
  mountPill();
}
