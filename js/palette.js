/* ==========================================================================
   Blumi — command palette
   Cmd+K or Ctrl+K. Commands plus every plan row and to-do in the day.
   The list is read from the page each time it opens, so it stays current.
   ========================================================================== */

const NS = 'http://www.w3.org/2000/svg';
const MAC = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

const state = {
  open: false,
  entries: [],
  matches: [],
  active: -1,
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

function shape(shapes) {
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

function symbol(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `assets/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

const ICONS = {
  search: () => shape([['circle', { cx: 11, cy: 11, r: 6.5 }], ['path', { d: 'M16 16l4 4' }]]),
  home: () => shape([['path', { d: 'M4 10.5 12 4l8 6.5' }], ['path', { d: 'M6.5 9.8V19h11V9.8' }]]),
  focus: () => shape([['circle', { cx: 12, cy: 12, r: 8 }], ['circle', { cx: 12, cy: 12, r: 3 }]]),
  week: () => shape([
    ['rect', { x: 4, y: 5.5, width: 16, height: 14, rx: 2.5 }],
    ['path', { d: 'M4 10h16' }],
    ['path', { d: 'M9.5 3.5v3' }],
    ['path', { d: 'M14.5 3.5v3' }]
  ]),
  clock: () => shape([['circle', { cx: 12, cy: 12, r: 8 }], ['path', { d: 'M12 7.5V12l3 2' }]]),
  dot: () => shape([['circle', { cx: 12, cy: 12, r: 4.5 }]]),
  plug: () => symbol('i-plug'),
  user: () => symbol('i-user'),
  refresh: () => symbol('i-refresh'),
  sun: () => symbol('i-sun'),
  moon: () => symbol('i-moon')
};

function press(selector) {
  const node = document.querySelector(selector);
  if (node instanceof HTMLElement) node.click();
  return Boolean(node);
}

function reveal(node) {
  if (!node) return;

  node.scrollIntoView({
    block: 'center',
    behavior: reduced() ? 'auto' : 'smooth'
  });

  node.classList.remove('is-palette-hit');
  /* restart the flash even when the same row runs twice */
  void node.offsetWidth;
  node.classList.add('is-palette-hit');

  window.setTimeout(() => node.classList.remove('is-palette-hit'), 1800);
}

/* ---- entries ------------------------------------------------------------ */

function rowTime(row) {
  const node = row.querySelector('.plan__time');
  if (!node) return '';

  const start = (node.firstChild?.textContent || '').trim();
  const end = (node.querySelector('small')?.textContent || '').trim();

  return [start, end].filter(Boolean).join('–');
}

function topRow() {
  const row = document.querySelector('#planList .plan__row');
  if (!row) return { title: '', meta: '' };

  const title = (row.querySelector('.plan__title')?.textContent || '').trim();
  const why = (row.querySelector('.plan__why')?.textContent || '').trim();

  return { title, meta: [rowTime(row), why].filter(Boolean).join(' · ') };
}

function weekControl() {
  return document.querySelector(
    '#weekViewBtn, [data-week-toggle], [data-week-view], [data-week="1"], [aria-controls="weekPanel"]'
  );
}

function commands() {
  const list = [];

  const add = (title, kind, icon, run) => {
    list.push({ title, kind, icon, run });
  };

  add('Go home', 'View', ICONS.home, () => press('.app-tab[data-view="home"], .app-dock [data-view="home"]'));
  add('Connections', 'View', ICONS.plug, () => press('.app-tab[data-view="connections"], .app-dock [data-view="connections"]'));
  add('Account', 'View', ICONS.user, () => press('.app-tab[data-view="account"], .app-dock [data-view="account"]'));
  add('Plan again', 'Action', ICONS.refresh, () => press('#planAgainBtn'));
  add('Refresh', 'Action', ICONS.refresh, () => press('#refreshBtn'));

  if (window.BlumiFocus) {
    add('Focus on one thing', 'Focus', ICONS.focus, () => {
      const row = topRow();
      window.BlumiFocus.open(row.title, row.meta);
    });
  }

  if (weekControl()) {
    add('Week view', 'View', ICONS.week, () => {
      const control = weekControl();
      if (control instanceof HTMLElement) control.click();
    });
  }

  add('Light theme', 'Theme', ICONS.sun, () => press('[data-set-theme="light"]'));
  add('Dark theme', 'Theme', ICONS.moon, () => press('[data-set-theme="dark"]'));

  const page = (url) => () => { window.location.href = url; };
  add('Home page', 'Site', ICONS.home, page('index.html'));
  add('Numbers', 'Site', ICONS.dot, page('numbers.html'));
  add('Privacy policy', 'Legal', ICONS.dot, page('privacy.html'));
  add('Terms of service', 'Legal', ICONS.dot, page('terms.html'));
  add('Cookie policy', 'Legal', ICONS.dot, page('cookies.html'));
  add('Refund policy', 'Legal', ICONS.dot, page('refund.html'));
  add('Accessibility statement', 'Legal', ICONS.dot, page('accessibility.html'));
  add('Email Blumi', 'Contact', ICONS.dot, page('mailto:arnavseth26@gmail.com'));

  return list;
}

function dayEntries() {
  const list = [];

  document.querySelectorAll('#planList .plan__row').forEach((row) => {
    const title = (row.querySelector('.plan__title')?.textContent || '').trim();
    if (!title) return;

    const time = rowTime(row);
    const why = (row.querySelector('.plan__why')?.textContent || '').trim();
    const meta = [time, why].filter(Boolean).join(' · ');

    list.push({
      title,
      kind: 'Plan',
      icon: ICONS.clock,
      run: () => {
        reveal(row);
        if (window.BlumiFocus) window.BlumiFocus.open(title, meta);
      }
    });
  });

  document.querySelectorAll('#todoList .todo').forEach((item) => {
    const title = (item.querySelector('.todo__title')?.textContent || '').trim();
    if (!title) return;

    list.push({
      title,
      kind: 'To do',
      icon: ICONS.dot,
      run: () => reveal(item)
    });
  });

  return list;
}

/* ---- build -------------------------------------------------------------- */

function build() {
  const backdrop = el('div', 'pal-backdrop');
  backdrop.id = 'palBackdrop';
  backdrop.hidden = true;

  const dialog = el('div', 'pal-sheet bl-glass');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'palTitle');

  const title = el('h2', 'visually-hidden', 'Commands and tasks');
  title.id = 'palTitle';

  const bar = el('div', 'pal-search');
  const icon = ICONS.search();
  icon.classList.add('pal-search__icon');

  const input = el('input', 'pal-input');
  input.type = 'text';
  input.id = 'palInput';
  input.placeholder = 'Type a command or task…';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'palList');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-label', 'Command or task');

  const hint = el('kbd', 'pal-esc', 'Esc');

  bar.append(icon, input, hint);

  const list = el('ul', 'pal-list');
  list.id = 'palList';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Results');

  const empty = el('p', 'pal-empty', 'No matches.');
  empty.hidden = true;
  empty.setAttribute('role', 'status');

  const foot = el('p', 'pal-foot', '↑ ↓ to move · Enter to run · Esc to close');

  dialog.append(title, bar, list, empty, foot);
  backdrop.append(dialog);
  document.body.append(backdrop);

  input.addEventListener('input', render);
  input.addEventListener('keydown', onKey);

  backdrop.addEventListener('pointerdown', (event) => {
    if (event.target === backdrop) close();
  });

  ui = { backdrop, dialog, input, list, empty };
}

/* ---- results ------------------------------------------------------------ */

function filter(text) {
  const query = String(text || '').trim().toLowerCase();
  if (!query) return state.entries;

  return state.entries.filter((entry) => {
    const haystack = `${entry.title} ${entry.kind}`.toLowerCase();
    return haystack.includes(query);
  });
}

function select(index, scroll) {
  if (!ui || !state.matches.length) return;

  const total = state.matches.length;
  const next = ((index % total) + total) % total;
  state.active = next;

  Array.from(ui.list.children).forEach((node, position) => {
    node.setAttribute('aria-selected', position === next ? 'true' : 'false');
  });

  ui.input.setAttribute('aria-activedescendant', `pal-opt-${next}`);

  const node = ui.list.children[next];
  if (scroll && node) node.scrollIntoView({ block: 'nearest' });
}

function render() {
  if (!ui) return;

  state.matches = filter(ui.input.value);
  ui.list.replaceChildren();

  state.matches.forEach((entry, index) => {
    const item = el('li', 'pal-item');
    item.id = `pal-opt-${index}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');

    const icon = entry.icon ? entry.icon() : ICONS.dot();

    item.append(icon, el('span', 'pal-item__label', entry.title), el('span', 'pal-item__kind', entry.kind));

    item.addEventListener('click', () => run(index));
    ui.list.append(item);
  });

  ui.empty.hidden = state.matches.length > 0;

  if (state.matches.length) select(0, false);
  else {
    state.active = -1;
    ui.input.removeAttribute('aria-activedescendant');
  }
}

function run(index) {
  const entry = state.matches[index];
  if (!entry) return;

  close();
  window.setTimeout(() => {
    try {
      entry.run();
    } catch (error) {
      console.error('Blumi command failed:', error);
    }
  }, 12);
}

/* ---- keys --------------------------------------------------------------- */

function onKey(event) {
  if (!state.open) return;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    select(state.active + 1, true);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    select(state.active - 1, true);
  } else if (event.key === 'Home') {
    event.preventDefault();
    select(0, true);
  } else if (event.key === 'End') {
    event.preventDefault();
    select(state.matches.length - 1, true);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    run(state.active);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    close();
  } else if (event.key === 'Tab') {
    /* one field, one list: keep the focus in the sheet */
    event.preventDefault();
    ui.input.focus();
  }
}

/* ---- open and close ----------------------------------------------------- */

function lock(on) {
  ['#appMain', '.app-nav', '.app-dock'].forEach((selector) => {
    const node = document.querySelector(selector);
    if (!node) return;
    if (on) node.setAttribute('inert', '');
    else node.removeAttribute('inert');
  });

  document.documentElement.classList.toggle('pal-lock', on);
}

function open(opener) {
  if (!ui) build();
  if (state.open) return;

  state.entries = [...commands(), ...dayEntries()];
  state.opener = opener || document.activeElement;
  state.open = true;

  ui.backdrop.hidden = false;
  ui.input.value = '';
  lock(true);
  render();

  ui.input.focus();
}

function close() {
  if (!ui || !state.open) return;

  state.open = false;
  state.matches = [];
  state.active = -1;
  ui.backdrop.hidden = true;
  ui.input.value = '';
  ui.list.replaceChildren();
  lock(false);

  const back = state.opener;
  state.opener = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
}

document.addEventListener('keydown', (event) => {
  /* one overlay at a time: the focus timer owns the screen while it runs */
  if (document.documentElement.classList.contains('focus-lock')) return;

  if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
    event.preventDefault();
    if (state.open) close();
    else open(document.activeElement);
  }
});

/* ---- the way in --------------------------------------------------------- */

function mountPill() {
  const nav = document.querySelector('.app-nav');
  if (!nav) return;

  const pill = el('button', 'pill app-search');
  pill.type = 'button';
  pill.id = 'palOpen';
  pill.setAttribute('aria-label', 'Search and commands');
  pill.setAttribute('aria-haspopup', 'dialog');

  const icon = ICONS.search();
  pill.append(icon, el('span', 'app-search__label', 'Search'), el('kbd', 'app-search__key', MAC ? '⌘K' : 'Ctrl K'));

  pill.addEventListener('click', () => open(pill));

  const before = nav.querySelector('.app-focus') || nav.querySelector('.theme-switch');
  if (before) nav.insertBefore(pill, before);
  else nav.append(pill);
}

if (document.querySelector('.app-main')) {
  build();
  mountPill();
}
