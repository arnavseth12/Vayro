/* ==========================================================================
   Blumi — streak
   Fills every [data-streak] on the page for a signed-in account:
     data-streak="chip"  a small link: sun icon + "12-day streak"
     data-streak="week"  the last seven days as suns on a horizon, plus XP
   Signed out, or rewards not set up: the hosts stay hidden.
   Needs js/account.js and js/rewards-client.js first.
   ========================================================================== */

(() => {
  'use strict';

  const api = window.BlumiRewards;
  const hosts = document.querySelectorAll('[data-streak]');
  if (!api || !hosts.length || !api.signedIn()) return;

  const dayNumber = (iso) => {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
  };

  function label(streak) {
    if (streak <= 0) return 'Start a streak';
    return streak === 1 ? '1-day streak' : `${streak}-day streak`;
  }

  function week(data) {
    const row = data.row || {};
    const streak = Number(row.streak) || 0;
    const last = row.last_day ? dayNumber(row.last_day) : null;
    const today = dayNumber(data.today);
    let suns = '';
    for (let i = 6; i >= 0; i -= 1) {
      const n = today - i;
      const lit = streak > 0 && last !== null && n <= last && n > last - streak;
      suns += `<i class="${lit ? 'is-lit' : ''}${i === 0 && lit ? ' is-today' : ''}"></i>`;
    }
    return `
      <span class="streak-week__top">
        <strong>${label(streak)}</strong>
        <span>${(Number(row.xp) || 0).toLocaleString('en-US')} XP</span>
      </span>
      <span class="suns" aria-hidden="true">${suns}</span>
      <span class="streak-week__note">${data.checkedIn ? 'Today counted. Come back tomorrow' : 'Open Blumi today to keep it'}</span>`;
  }

  function paint(data) {
    const streak = Number((data.row || {}).streak) || 0;
    hosts.forEach((host) => {
      if (host.dataset.streak === 'week') host.innerHTML = week(data);
      else host.innerHTML = `<svg aria-hidden="true"><use href="assets/icons.svg#i-horizon"></use></svg><span>${label(streak)}</span>`;
      host.setAttribute('aria-label', `${label(streak)}. Open rewards`);
      host.hidden = false;
    });
  }

  /* On the app the visit itself is the check-in, so count it before reading. */
  const onApp = document.body.classList.contains('app-page');
  (onApp ? api.checkin().catch(() => null) : Promise.resolve())
    .then(() => api.me())
    .then(paint)
    .catch(() => { /* rewards not set up or offline: leave the hosts hidden */ });
})();
