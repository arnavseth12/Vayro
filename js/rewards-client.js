/* ==========================================================================
   Blumi — rewards client
   Talks to the Supabase functions in
   supabase/migrations/20261216000000_rewards.sql.
   Needs window.Account (js/account.js) to be loaded first.
   ========================================================================== */

window.BlumiRewards = (() => {
  'use strict';

  function account() {
    const current = window.Account;
    return current && current.signedIn ? current : null;
  }

  const signedIn = () => Boolean(account());

  async function rpc(name, body) {
    const current = account();
    if (!current) {
      const error = new Error('Not signed in');
      error.code = 'NOT_SIGNED_IN';
      throw error;
    }

    const config = current.config();
    const token = await current.token();
    if (!token) {
      const error = new Error('Not signed in');
      error.code = 'NOT_SIGNED_IN';
      throw error;
    }

    let response;
    try {
      response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body || {})
      });
    } catch (error) {
      const failure = new Error('Cannot reach the rewards service. Check your connection.');
      failure.network = true;
      throw failure;
    }

    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (error) { /* not JSON */ }

    if (!response.ok) {
      const failure = new Error(
        (data && (data.message || data.error_description || data.hint)) ||
        `Request failed (${response.status})`
      );
      failure.code = data && data.code;
      failure.status = response.status;
      throw failure;
    }

    return data;
  }

  /* Fire and forget. A quest that fails must never break the page. */
  function quest(name) {
    if (!signedIn()) return Promise.resolve(null);
    return rpc('rewards_quest', { p_quest: name }).catch(() => null);
  }

  const checkin = () => rpc('rewards_checkin');
  const me = () => rpc('rewards_me');

  /* The day counts when the app is opened. app.html gets this for free. */
  function autoCheckin() {
    if (!document.body || !document.body.classList.contains('app-page')) return;
    if (!signedIn()) return;
    rpc('rewards_checkin').catch(() => null);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoCheckin, { once: true });
  } else {
    autoCheckin();
  }

  return { rpc, quest, checkin, me, signedIn };
})();
