/* ==========================================================================
   Blumi — rewards page
   Reads one call, rewards_me, and draws XP, level, streak, quests, invites
   and recent activity. Writes go through rewards_checkin,
   rewards_quest and rewards_apply_referral.
   ========================================================================== */

import { mountAll } from './mascot.js';

const LEVELS = [
  { xp: 0, name: 'First light' },
  { xp: 250, name: 'Early bird' },
  { xp: 750, name: 'Steady' },
  { xp: 2000, name: 'Anchor' },
  { xp: 5000, name: 'North star' }
];

const QUESTS = [
  { key: 'share', name: 'Share a plan', how: "Share today's plan from the app.", xp: 500 },
  { key: 'install', name: 'Install the app', how: 'Add Blumi to your desktop or home screen.', xp: 500 },
  { key: 'streak30', name: '30 days in a row', how: 'Keep a 30-day streak. It pays once, at day 30.', xp: 1000 }
];

/* What a level unlocks. Keep keys and XP in step with rewards_cost() in
   supabase/migrations/20261217000000_reward_claims.sql. */
const REWARDS = [
  { key: 'wallpapers', xp: 250, name: 'Sunrise wallpapers', what: 'A set of phone and desktop wallpapers, sent by email', tag: 'Free' },
  { key: 'month', xp: 750, name: 'One month of Blumi free', what: 'Added to your membership when paid plans start', tag: 'Free' },
  { key: 'stickers', xp: 750, name: 'Blumi sticker sheet', what: 'Mailed to you anywhere in the US', tag: 'Mailed' },
  { key: 'coffee', xp: 2000, name: 'A coffee on us', what: 'A $5 coffee gift card, sent by email', tag: 'Gift card' },
  { key: 'three-months', xp: 2000, name: 'Three months of Blumi free', what: 'Added to your membership when paid plans start', tag: 'Free' },
  { key: 'year', xp: 5000, name: 'A year of Blumi free', what: 'Twelve months on us for reaching North star', tag: 'Free' }
];

const REF_KEY = 'blumi-ref-v1';
const state = { data: null, busy: false };

const $ = (id) => document.getElementById(id);

/* ---- small helpers ----------------------------------------------------- */

const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const dayNumber = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

const addDays = (iso, n) => new Date((dayNumber(iso) + n) * 86400000).toISOString().slice(0, 10);

const fmtDay = (iso) => new Date(dayNumber(iso) * 86400000)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const fmtStamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const xpForDay = (streakNumber) => 10 * (1 + Math.min(Math.floor((streakNumber - 1) / 7), 4));

function say(text) {
  const node = $('rwStatus');
  if (node) node.textContent = text || '';
}

function show(panel, detail) {
  $('rwSignin').hidden = panel !== 'signin';
  $('rwSetup').hidden = panel !== 'setup';
  $('rwError').hidden = panel !== 'error';
  $('rwBoard').hidden = panel !== 'board';
  if (panel === 'error' && detail) $('rwErrorText').textContent = detail;
}

function isMissing(err) {
  const text = String((err && err.message) || '');
  if (err && ['PGRST202', 'PGRST205', '42P01', '42883'].includes(err.code)) return true;
  return /rewards_me|rewards_checkin|reward/i.test(text) &&
    /not find|does not exist|schema cache|could not find/i.test(text);
}

/* ---- render ------------------------------------------------------------ */

const levelFor = (xp) => LEVELS.reduce((name, level) => (xp >= level.xp ? level.name : name), LEVELS[0].name);

/* The catalog shows to everyone; claim buttons only to a signed-in account. */
function renderShop() {
  const data = state.data || {};
  const xp = Number((data.row || {}).xp) || 0;
  const claimed = new Set(data.claims || []);
  const signedIn = Boolean(state.data);

  $('rwShop').innerHTML = REWARDS.map((item) => {
    const open = signedIn && xp >= item.xp;
    const done = claimed.has(item.key);
    let action;
    if (done) action = '<span class="rw-shop__state">Claimed</span>';
    else if (open) action = `<button class="rw-btn rw-btn--primary" type="button" data-claim="${item.key}">Claim</button>`;
    else action = `<span class="rw-shop__state">${signedIn ? `${(item.xp - xp).toLocaleString('en-US')} XP to go` : 'Locked'}</span>`;

    return `<li class="rw-shop__item${open || done ? ' is-open' : ''}">
      <span class="rw-shop__sun" aria-hidden="true"></span>
      <span class="rw-shop__copy">
        <strong>${esc(item.name)}</strong>
        <span>${esc(item.what)}</span>
      </span>
      <span class="rw-shop__meta">${esc(item.tag)} · ${esc(levelFor(item.xp))}, ${item.xp.toLocaleString('en-US')} XP</span>
      <span class="rw-shop__action">${action}</span>
    </li>`;
  }).join('');
}

function render() {
  const data = state.data || {};
  const row = data.row || {};
  const xp = Number(row.xp) || 0;
  const today = data.today;
  const checkedIn = Boolean(data.checkedIn);
  const streak = Number(row.streak) || 0;
  const longest = Number(row.longest_streak) || 0;
  const lastDay = row.last_day || null;
  const invites = Number(row.invites) || 0;

  show('board');
  renderShop();

  /* level */
  let levelIndex = 0;
  LEVELS.forEach((level, index) => { if (xp >= level.xp) levelIndex = index; });
  const level = LEVELS[levelIndex];
  const next = LEVELS[levelIndex + 1] || null;

  $('rwLevelNum').textContent = `Level ${levelIndex + 1}`;
  $('rwLevelName').textContent = level.name;
  $('rwXpTotal').textContent = xp.toLocaleString('en-US');

  if (next) {
    const span = next.xp - level.xp;
    const done = xp - level.xp;
    $('rwBar').style.width = `${Math.max(4, Math.min(100, Math.round((done / span) * 100)))}%`;
    $('rwNext').textContent =
      `${(next.xp - xp).toLocaleString('en-US')} XP to Level ${levelIndex + 2} · ${next.name}`;
  } else {
    $('rwBar').style.width = '100%';
    $('rwNext').textContent = 'Top level reached. Every level stays once it is open.';
  }

  $('rwLevels').innerHTML = LEVELS.map((item, index) => {
    const on = index <= levelIndex;
    const current = index === levelIndex;
    return `<li class="rw-ladder__row${on ? ' is-on' : ''}${current ? ' is-now' : ''}">
      <span class="rw-ladder__n">${index + 1}</span>
      <span class="rw-ladder__name">${esc(item.name)}</span>
      <span class="rw-ladder__xp">${item.xp.toLocaleString('en-US')} XP</span>
    </li>`;
  }).join('');

  /* streak */
  const yesterday = lastDay && dayNumber(lastDay) === dayNumber(today) - 1;
  const nextStreak = checkedIn ? streak : (yesterday ? streak + 1 : 1);

  $('rwStreakNum').textContent = streak;
  $('rwBest').textContent = longest;

  const week = [];
  for (let i = 6; i >= 0; i -= 1) {
    const iso = addDays(today, -i);
    const n = dayNumber(iso);
    const done = streak > 0 && lastDay &&
      n <= dayNumber(lastDay) && n > dayNumber(lastDay) - streak;
    const weekday = new Date(n * 86400000).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    week.push(
      `<li class="rw-day${done ? ' is-on' : ''}${i === 0 ? ' is-today' : ''}" title="${iso}">` +
      `<span class="rw-day__dot" aria-hidden="true"></span>` +
      `<span class="rw-day__label">${weekday.slice(0, 1)}</span></li>`
    );
  }
  $('rwWeek').innerHTML = week.join('');

  const checkin = $('rwCheckin');
  checkin.disabled = checkedIn || state.busy;
  checkin.textContent = checkedIn
    ? 'Checked in today'
    : `Check in today · +${xpForDay(nextStreak)} XP`;

  let streakNote;
  if (checkedIn) {
    streakNote = lastDay ? `Last check-in: ${fmtDay(lastDay)}. Come back tomorrow.` : '';
  } else if (yesterday) {
    streakNote = 'Yesterday counted. Check in now to keep the streak.';
  } else if (streak > 0) {
    streakNote = 'A day was missed. Today starts the count again at 1.';
  } else {
    streakNote = 'Check in to start your streak.';
  }
  $('rwStreakNote').textContent = streakNote;

  /* invite */
  const code = row.code || '';
  $('rwCode').textContent = code || '—';
  $('rwInvites').textContent = invites.toLocaleString('en-US');

  const link = new URL('rewards.html', location.href);
  if (code) link.searchParams.set('ref', code);
  $('rwLink').value = code ? link.toString() : '';

  const referred = Boolean(row.referred_by);
  $('rwRefForm').hidden = referred;
  $('rwReferred').hidden = !referred;

  /* quests */
  const paid = new Set((data.quests || []).map((item) => item.quest));
  const list = [
    {
      name: 'Use Blumi today',
      how: 'Open the app or check in here.',
      xp: xpForDay(nextStreak),
      done: checkedIn,
      daily: true
    },
    {
      name: 'Invite a friend',
      how: 'Share your link. It pays when a friend adds your code.',
      xp: 1000,
      done: invites > 0,
      count: invites > 0 ? `${invites} joined` : ''
    },
    ...QUESTS.map((quest) => ({
      ...quest,
      done: quest.key === 'streak30' ? (longest >= 30 || paid.has('streak30')) : paid.has(quest.key)
    }))
  ];

  $('rwQuests').innerHTML = list.map((item) => `
    <li class="rw-quest${item.done ? ' is-done' : ''}">
      <span class="rw-quest__mark" aria-hidden="true">${item.done ? '✓' : ''}</span>
      <span class="rw-quest__copy">
        <strong>${esc(item.name)}</strong>
        <span>${esc(item.how)}</span>
      </span>
      <span class="rw-quest__side">
        <span class="rw-quest__xp">+${Number(item.xp).toLocaleString('en-US')} XP</span>
        <span class="rw-quest__state">${item.done ? (item.count || 'Done') : 'To do'}</span>
      </span>
    </li>`).join('');

  /* recent activity */
  const events = data.events || [];
  $('rwEvents').innerHTML = events.length
    ? events.map((event) => `
        <li class="rw-event">
          <span class="rw-event__note">${esc(event.note || event.kind)}</span>
          <span class="rw-event__date">${esc(fmtStamp(event.created_at))}</span>
          <span class="rw-event__xp">+${Number(event.xp) || 0} XP</span>
        </li>`).join('')
    : '<li class="rw-empty">No XP yet. Check in to start.</li>';
}

/* ---- data -------------------------------------------------------------- */

async function load() {
  const api = window.BlumiRewards;
  if (!api || !api.signedIn()) {
    state.data = null;
    renderShop();
    show('signin');
    say('');
    return;
  }

  try {
    state.data = await api.me();
    render();
  } catch (error) {
    if (error.code === 'NOT_SIGNED_IN') show('signin');
    else if (isMissing(error)) show('setup');
    else show('error', error.message);
  }
}

async function copy(text, button) {
  if (!text) return;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (error) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    try { ok = document.execCommand('copy'); } catch (failure) { ok = false; }
    area.remove();
  }
  const old = button.textContent;
  button.textContent = ok ? 'Copied' : 'Copy failed';
  window.setTimeout(() => { button.textContent = old; }, 1600);
}

/* ---- wiring ------------------------------------------------------------ */

function wire() {
  $('rwCheckin').addEventListener('click', async () => {
    if (state.busy) return;
    state.busy = true;
    $('rwCheckin').disabled = true;
    try {
      const result = await window.BlumiRewards.checkin();
      state.busy = false;
      await load();
      if (result && result.already) say('You already checked in today.');
      else if (result) say(`Checked in. +${result.xp} XP for day ${result.streak}.`);
    } catch (error) {
      state.busy = false;
      $('rwCheckin').disabled = false;
      if (isMissing(error)) show('setup');
      else say(error.message || 'Could not check in. Try again.');
    }
  });

  $('rwShop').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-claim]');
    if (!button || state.busy) return;
    const reward = REWARDS.find((item) => item.key === button.dataset.claim);
    state.busy = true;
    button.disabled = true;
    try {
      await window.BlumiRewards.rpc('rewards_claim', { p_reward: reward.key });
      state.busy = false;
      await load();
      say(`Claimed: ${reward.name}. We will email your account address about it.`);
    } catch (error) {
      state.busy = false;
      button.disabled = false;
      if (isMissing(error)) show('setup');
      else say(error.message || 'Could not claim that reward. Try again.');
    }
  });

  $('rwCopyCode').addEventListener('click', (event) => {
    copy($('rwCode').textContent.trim(), event.currentTarget);
  });

  $('rwCopyLink').addEventListener('click', (event) => {
    copy($('rwLink').value.trim(), event.currentTarget);
  });

  $('rwRefForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('rwRefInput');
    const button = $('rwRefBtn');
    const code = input.value.trim().toUpperCase();
    if (!code) { say('Enter a friend\u2019s code.'); return; }
    button.disabled = true;
    try {
      await window.BlumiRewards.rpc('rewards_apply_referral', { p_code: code });
      try { localStorage.removeItem(REF_KEY); } catch (error) { /* ignore */ }
      input.value = '';
      await load();
      say('Code added. +1,000 XP.');
    } catch (error) {
      if (isMissing(error)) show('setup');
      else say(error.message || 'Could not add that code.');
    }
    button.disabled = false;
  });
}

async function boot() {
  try { mountAll(); } catch (error) { /* faces are optional */ }

  /* Keep an invite from a link until the visitor signs in. */
  let invited = '';
  try {
    const fromUrl = new URLSearchParams(location.search).get('ref');
    if (fromUrl) localStorage.setItem(REF_KEY, fromUrl.trim().toUpperCase());
    const saved = fromUrl || localStorage.getItem(REF_KEY);
    if (saved) {
      invited = saved.trim().toUpperCase();
      $('rwRefInput').value = invited;
    }
  } catch (error) { /* storage is off */ }

  wire();
  await load();

  if (invited && !$('rwSignin').hidden) {
    say('You followed an invite link. Sign in, then add the code here.');
  }
}

boot();
