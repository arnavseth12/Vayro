/* ==========================================================================
   Blumi — share a plan
   Two jobs, one file:
   1. share.html: read a plan out of the address and show it, read only.
   2. app.html: a Share pill that puts today's plan into a link.
   The plan lives inside the URL after #, so no server ever sees it.
   ========================================================================== */

import { mountAll } from './mascot.js';

const PLAN_KEY = 'blumi-plan-v3';
const MAX_BLOCKS = 40;
const LIMIT = {
  date: 60,
  title: 220,
  note: 400,
  plannedAt: 10,
  time: 5,
  why: 300,
  label: 40,
  value: 40
};

/* The sample day, used when there is no plan in this browser. It is the same
   day the app shows in preview mode. */
const SAMPLE = {
  date: 'Thursday, December 10',
  title: 'Send Priya your answer before lunch, then protect the afternoon for the proposal.',
  note: '',
  plannedAt: '10:20',
  why: [
    { label: 'Best hour', value: '09:30' },
    { label: 'Protected', value: '90 min' },
    { label: 'Moved', value: '1' }
  ],
  blocks: [
    { start: '09:30', end: '09:45', title: 'Team standup', why: 'Google Calendar' },
    { start: '10:30', end: '11:00', title: 'Replies to Priya and Marcus', why: 'Both are waiting today' },
    { start: '13:00', end: '14:00', title: 'Design review', why: 'Google Calendar' },
    { start: '14:15', end: '15:45', title: 'Finish the proposal draft', why: 'Longest free stretch' }
  ]
};

const SVG = 'http://www.w3.org/2000/svg';
const ICON_ROUTE = {
  share: [
    'M12 15.5V4',
    'm7.6 8.4 4.4-4.4 4.4 4.4',
    'M5 13.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-5.5'
  ],
  copy: [
    'M9 9h8.5A1.5 1.5 0 0 1 19 10.5V19a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 19v-8.5A1.5 1.5 0 0 1 9 9Z',
    'M7.5 6.5V5A1.5 1.5 0 0 1 9 3.5h8.5A1.5 1.5 0 0 1 19 5v8.5'
  ],
  tick: ['m5 12.5 4.5 4.5L19 7.5']
};

/* ---- small helpers ------------------------------------------------------ */

const el = (id) => document.getElementById(id);

function makeIcon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  (ICON_ROUTE[name] || []).forEach((d) => {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  });
  return svg;
}

const clean = (value, max) => {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
};

const clock = (value) => {
  const text = String(value == null ? '' : value).trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : '';
};

const minutes = (time) => {
  const text = clock(time);
  if (!text) return null;
  return Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
};

function clockText(total) {
  if (!total || total < 0) return '';
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function displayDate(value) {
  const text = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(`${text}T12:00:00`);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

/* ---- base64url ---------------------------------------------------------- */

function bytesToB64url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToBytes(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const gzipOk = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

async function encodePlan(plan) {
  const bytes = new TextEncoder().encode(JSON.stringify(plan));

  if (gzipOk()) {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      const packed = new Uint8Array(await new Response(stream).arrayBuffer());
      return `1g.${bytesToB64url(packed)}`;
    } catch (error) { /* fall back to plain JSON */ }
  }

  return `1j.${bytesToB64url(bytes)}`;
}

async function decodePlan(text) {
  const value = String(text || '');
  const dot = value.indexOf('.');
  if (dot < 2) return null;

  const kind = value.slice(0, dot);
  const body = value.slice(dot + 1);
  if (!body) return null;

  let bytes;
  try {
    bytes = b64urlToBytes(body);
  } catch (error) {
    return null;
  }

  let json = '';
  try {
    if (kind === '1g' && gzipOk()) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      json = await new Response(stream).text();
    } else if (kind === '1j') {
      json = new TextDecoder().decode(bytes);
    } else {
      return null;
    }
  } catch (error) {
    return null;
  }

  let raw = null;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    return null;
  }

  return normalizePlan(raw);
}

/* ---- validate ----------------------------------------------------------- */

function normalizeBlock(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = clean(raw.title, LIMIT.title);
  if (!title) return null;
  return {
    start: clock(raw.start),
    end: clock(raw.end),
    title,
    why: clean(raw.why, LIMIT.why)
  };
}

function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const blocks = (Array.isArray(raw.blocks) ? raw.blocks : [])
    .slice(0, MAX_BLOCKS)
    .map(normalizeBlock)
    .filter(Boolean);

  if (!blocks.length) return null;

  const why = (Array.isArray(raw.why) ? raw.why : [])
    .slice(0, 4)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const label = clean(item.label, LIMIT.label);
      const value = clean(item.value, LIMIT.value);
      return label ? { label, value } : null;
    })
    .filter(Boolean);

  return {
    date: clean(raw.date, LIMIT.date),
    title: clean(raw.title, LIMIT.title),
    note: clean(raw.note, LIMIT.note),
    plannedAt: clean(raw.plannedAt, LIMIT.plannedAt),
    why,
    blocks
  };
}

/* ---- copy --------------------------------------------------------------- */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) { /* older browsers, or no permission */ }

  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    ok = false;
  }
  area.remove();
  return ok;
}

function plainText(plan, url) {
  const lines = ['Blumi — a plan for today', ''];
  if (plan.date) lines.push(displayDate(plan.date));
  if (plan.title) lines.push('', plan.title);
  lines.push('');

  plan.blocks.forEach((block) => {
    const span = block.start && block.end
      ? `${block.start}–${block.end}`
      : block.start || 'Any time';
    lines.push(`${span}  ${block.title}`);
    if (block.why) lines.push(`   ${block.why}`);
  });

  if (plan.note) lines.push('', plan.note);
  lines.push('', `Made with Blumi · ${url}`);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function planMeta(plan) {
  const parts = [`${plan.blocks.length} block${plan.blocks.length === 1 ? '' : 's'}`];

  const spans = plan.blocks
    .map((block) => {
      const start = minutes(block.start);
      const end = minutes(block.end);
      return start != null && end != null && end > start ? end - start : null;
    })
    .filter((value) => value != null);

  if (spans.length === plan.blocks.length) {
    const total = clockText(spans.reduce((sum, value) => sum + value, 0));
    if (total) parts.push(`${total} planned`);
  }

  if (plan.plannedAt) parts.push(`planned at ${plan.plannedAt}`);
  return parts.join(' · ');
}

function flash(node, message) {
  if (!node) return;
  node.textContent = message;
  node.classList.add('is-on');
  window.clearTimeout(flash.timer);
  flash.timer = window.setTimeout(() => {
    node.textContent = '';
    node.classList.remove('is-on');
  }, 4200);
}

/* ==========================================================================
   1. The share page
   ========================================================================== */

function sharePayloadFromUrl() {
  const hash = String(location.hash || '').replace(/^#/, '');
  if (!hash) return '';
  const params = new URLSearchParams(hash);
  return params.get('p') || '';
}

function renderSharePage() {
  const refs = {
    kicker: el('shareKicker'),
    date: el('shareDate'),
    title: el('shareTitle'),
    meta: el('shareMeta'),
    list: el('shareList'),
    empty: el('shareEmpty'),
    why: el('shareWhy'),
    whyRows: el('shareWhyRows'),
    note: el('shareNote'),
    copyLink: el('copyLink'),
    copyTextBtn: el('copyText'),
    copied: el('shareCopied')
  };

  if (!refs.list || !refs.title) return;

  const state = { plan: null };

  function showEmpty(message) {
    refs.empty.hidden = false;
    refs.empty.textContent = message || 'This link has no plan in it. The link may be incomplete.';
    refs.list.hidden = true;
    refs.list.replaceChildren();
    refs.why.hidden = true;
    refs.meta.textContent = '';
    refs.date.hidden = true;
    refs.kicker.textContent = 'Nothing to show';
    refs.title.textContent = 'This link has no plan in it.';
    refs.note.textContent = 'A shared link can break when a chat app shortens it. Ask for the link again, or make your own plan.';
    refs.copyTextBtn.hidden = true;
  }

  function render(plan) {
    refs.empty.hidden = true;
    refs.list.hidden = false;
    refs.copyTextBtn.hidden = false;

    refs.kicker.textContent = 'A shared plan';
    refs.date.textContent = displayDate(plan.date);
    refs.date.hidden = !plan.date;
    refs.title.textContent = plan.title || 'A plan for today.';
    refs.meta.textContent = planMeta(plan);

    refs.list.replaceChildren();
    plan.blocks.forEach((block) => {
      const item = document.createElement('li');
      item.className = 'share-row';

      const time = document.createElement('span');
      time.className = 'share-time';
      time.textContent = block.start || '—';
      if (block.end) {
        const end = document.createElement('small');
        end.textContent = block.end;
        time.append(end);
      }

      const rail = document.createElement('span');
      rail.className = 'share-rail';
      rail.setAttribute('aria-hidden', 'true');

      const body = document.createElement('div');
      body.className = 'share-rowbody';

      const title = document.createElement('p');
      title.className = 'share-rowtitle';
      title.textContent = block.title;
      body.append(title);

      if (block.why) {
        const why = document.createElement('p');
        why.className = 'share-rowwhy';
        why.textContent = block.why;
        body.append(why);
      }

      item.append(time, rail, body);
      refs.list.append(item);
    });

    if (plan.why.length) {
      refs.why.hidden = false;
      refs.whyRows.replaceChildren();
      plan.why.forEach((row) => {
        const dt = document.createElement('dt');
        dt.textContent = row.label;
        const dd = document.createElement('dd');
        dd.textContent = row.value;
        refs.whyRows.append(dt, dd);
      });
    } else {
      refs.why.hidden = true;
    }

    if (plan.note) {
      refs.note.textContent = plan.note;
    } else {
      refs.note.textContent = 'This link holds the plan inside the address. Blumi stores nothing on a server.';
    }

    if (plan.date) document.title = `${displayDate(plan.date)} — Blumi`;
  }

  refs.copyLink.addEventListener('click', async () => {
    const ok = await copyText(location.href);
    flash(refs.copied, ok ? 'Link copied.' : 'Could not copy. Select the address bar and copy it.');
  });

  refs.copyTextBtn.addEventListener('click', async () => {
    const plan = state.plan;
    if (!plan) return;
    const ok = await copyText(plainText(plan, location.href));
    flash(refs.copied, ok ? 'Copied as text.' : 'Could not copy. Try the link button.');
  });

  const payload = sharePayloadFromUrl();
  if (!payload) {
    showEmpty();
    return;
  }

  decodePlan(payload).then((plan) => {
    if (!plan) {
      showEmpty();
      return;
    }
    state.plan = plan;
    render(plan);
  });
}

/* ==========================================================================
   2. The app side: a Share pill and a glass sheet
   ========================================================================== */

function readStoredPlan() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null');
  } catch (error) {
    return null;
  }

  if (!saved || !Array.isArray(saved.blocks) || !saved.blocks.length) return null;

  return normalizePlan({
    date: saved.date,
    title: saved.note || '',
    plannedAt: saved.plannedAt,
    blocks: saved.blocks.map((block) => ({
      start: block.start,
      end: block.end,
      title: block.title,
      why: block.reason
    }))
  });
}

function buildShareDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'share-dialog';
  dialog.id = 'shareDialog';
  dialog.setAttribute('aria-labelledby', 'shareDialogTitle');

  const inner = document.createElement('div');
  inner.className = 'share-dialog__inner';

  const close = document.createElement('button');
  close.className = 'share-dialog__close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  close.addEventListener('click', () => dialog.close());

  const title = document.createElement('h2');
  title.className = 'share-dialog__title';
  title.id = 'shareDialogTitle';
  title.textContent = 'Share this day';

  const note = document.createElement('p');
  note.className = 'share-dialog__note';
  note.id = 'shareDialogNote';

  const field = document.createElement('div');
  field.className = 'share-field';

  const input = document.createElement('input');
  input.className = 'share-field__input';
  input.id = 'shareDialogUrl';
  input.type = 'text';
  input.readOnly = true;
  input.spellcheck = false;
  input.setAttribute('aria-label', 'The share link');
  field.append(input);

  const actions = document.createElement('div');
  actions.className = 'share-dialog__actions';

  const copyLink = document.createElement('button');
  copyLink.className = 'pill pill--dark';
  copyLink.type = 'button';
  copyLink.append(makeIcon('share'));
  const copyLinkLabel = document.createElement('span');
  copyLinkLabel.textContent = 'Copy link';
  copyLink.append(copyLinkLabel);

  const copyAsText = document.createElement('button');
  copyAsText.className = 'pill';
  copyAsText.type = 'button';
  copyAsText.append(makeIcon('copy'));
  const copyTextLabel = document.createElement('span');
  copyTextLabel.textContent = 'Copy as text';
  copyAsText.append(copyTextLabel);

  actions.append(copyLink, copyAsText);

  const status = document.createElement('p');
  status.className = 'share-dialog__status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  inner.append(close, title, note, field, actions, status);
  dialog.append(inner);
  document.body.append(dialog);

  const state = { plan: null, url: '' };

  async function fill(plan) {
    state.plan = plan;
    const payload = await encodePlan(plan);
    const url = new URL('share.html', location.href);
    url.hash = `p=${payload}`;
    state.url = url.toString();
    input.value = state.url;

    if (plan.isSample) {
      title.textContent = 'Share the sample day';
      note.textContent = 'This is the sample day, not your own. The plan travels inside the link, and Blumi stores nothing on a server.';
    } else {
      title.textContent = 'Share this day';
      note.textContent = 'The plan travels inside the link. Anyone with the link can read it, and Blumi stores nothing on a server.';
    }

    status.textContent = '';
  }

  copyLink.addEventListener('click', async () => {
    const ok = await copyText(state.url);
    status.textContent = ok ? 'Link copied.' : 'Could not copy. Select the link and copy it yourself.';
    copyLinkLabel.textContent = ok ? 'Copied' : 'Try again';
    window.setTimeout(() => { copyLinkLabel.textContent = 'Copy link'; }, 2200);
    if (ok) window.BlumiRewards?.quest('share');
  });

  copyAsText.addEventListener('click', async () => {
    if (!state.plan) return;
    const ok = await copyText(plainText(state.plan, state.url));
    status.textContent = ok ? 'Copied as text, with the link at the end.' : 'Could not copy. Select the link and copy it yourself.';
    if (ok) window.BlumiRewards?.quest('share');
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return { dialog, fill };
}

function initAppShare() {
  const head = document.querySelector('#viewHome .sheet__head');
  const refresh = el('refreshBtn');
  if (!head) return;

  const button = document.createElement('button');
  button.className = 'pill share-app-btn';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.append(makeIcon('share'));
  const label = document.createElement('span');
  label.textContent = 'Share';
  button.append(label);

  if (refresh && refresh.parentElement === head) {
    head.insertBefore(button, refresh);
  } else {
    head.append(button);
  }

  const { dialog, fill } = buildShareDialog();
  const hasPlan = () => Boolean(readStoredPlan());

  function updateLabel() {
    const real = hasPlan();
    label.textContent = real ? 'Share' : 'Share sample';
    button.setAttribute(
      'aria-label',
      real ? 'Share this day as a link' : 'Share the sample day as a link'
    );
  }

  updateLabel();

  const list = el('planList');
  if (list && typeof MutationObserver === 'function') {
    new MutationObserver(updateLabel).observe(list, { childList: true, subtree: true });
  }

  button.addEventListener('click', async () => {
    const plan = readStoredPlan() || { ...SAMPLE, isSample: true };
    await fill(plan);
    if (!dialog.open) dialog.showModal();
  });
}

/* ---- boot --------------------------------------------------------------- */

function boot() {
  if (document.body.classList.contains('app-page')) {
    initAppShare();
    return;
  }

  try {
    mountAll();
  } catch (error) {
    console.error('Blumi faces did not load:', error);
  }

  if (document.body.classList.contains('share-page')) renderSharePage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
