/* ==========================================================================
   Blumi — membership
   The Stripe Payment Link takes the card. The webhook writes the subscription.
   This page reads that row and opens the app only when it is active.
   ========================================================================== */

import { mountAll } from './mascot.js';

const ACTIVE = new Set(['active', 'trialing']);
const POLL_MS = 2000;
const POLL_TRIES = 20;

const state = {
  active: false,
  busy: false,
  polling: false,
  tries: 0
};

const refs = {
  status: document.getElementById('billingStatus'),
  checkout: document.getElementById('checkoutBtn'),
  openApp: document.getElementById('openApp'),
  signOut: document.getElementById('signOutBtn')
};

const signedIn = () => Boolean(window.Account && window.Account.signedIn);

function setStatus(message, kind = '') {
  refs.status.textContent = message || '';
  refs.status.classList.toggle('is-error', kind === 'error');
  refs.status.classList.toggle('is-ok', kind === 'ok');
}

function setBusy(value) {
  state.busy = value;
  refs.checkout.disabled = value;
  refs.checkout.textContent = value ? 'Please wait…' : 'Start subscription';
}

function isActive(row) {
  if (!row || !ACTIVE.has(row.status)) return false;
  if (!row.current_period_end) return true;
  return new Date(row.current_period_end).getTime() > Date.now();
}

async function getSubscription() {
  const account = window.Account;
  if (!account) throw new Error('Sign-in did not load. Reload the page.');

  const config = account.config();
  const token = await account.token();
  if (!token) throw new Error('Please sign in again.');

  const url = `${config.url}/rest/v1/subscriptions` +
    `?select=status,current_period_end,cancel_at_period_end` +
    `&user_id=eq.${encodeURIComponent(account.user.id)}`;

  const response = await fetch(url, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error('Could not check your membership. Try again.');
  }

  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] || null : null;
}

function render() {
  refs.openApp.hidden = !state.active;
  refs.checkout.hidden = state.active;

  if (state.active) {
    setStatus('Your membership is active.', 'ok');
    refs.checkout.textContent = 'Start subscription';
    return;
  }

  setStatus('Start your membership to open Blumi.');
}

async function load() {
  try {
    const row = await getSubscription();
    state.active = isActive(row);
    render();

    if (state.active) {
      window.setTimeout(() => window.location.replace('app.html'), 700);
    }
  } catch (error) {
    setStatus(error.message || 'Could not check your membership.', 'error');
  }
}

function paymentUrl() {
  const base = String(window.VAYRO_CONFIG?.stripePaymentLink || '').trim();
  if (!base) return '';

  try {
    const url = new URL(base);
    url.searchParams.set('client_reference_id', window.Account.user.id);
    if (window.Account.user.email) {
      url.searchParams.set('prefilled_email', window.Account.user.email);
    }
    return url.toString();
  } catch (error) {
    return '';
  }
}

function startCheckout() {
  if (state.busy) return;

  const url = paymentUrl();
  if (!url) {
    setStatus('The Stripe payment link is not set up yet.', 'error');
    return;
  }

  setBusy(true);
  setStatus('Opening Stripe…');
  window.location.href = url;
}

async function poll() {
  if (state.polling) return;

  state.polling = true;
  state.tries = 0;
  setStatus('Payment received. Waiting for Stripe to confirm…');

  const tick = async () => {
    state.tries += 1;

    try {
      const row = await getSubscription();
      if (isActive(row)) {
        state.active = true;
        state.polling = false;
        render();
        setStatus('Payment confirmed. Opening Blumi…', 'ok');
        window.setTimeout(() => window.location.replace('app.html'), 700);
        return;
      }
    } catch (error) {
      /* keep waiting; the webhook may still be arriving */
    }

    if (state.tries >= POLL_TRIES) {
      state.polling = false;
      setStatus('Payment received. Stripe is still confirming. Refresh this page in a moment.', 'error');
      return;
    }

    window.setTimeout(tick, POLL_MS);
  };

  tick();
}

async function signOut() {
  refs.signOut.disabled = true;
  try {
    if (window.Account) await window.Account.signOut();
  } catch (error) { /* drop the local session anyway */ }
  window.location.replace('signin.html');
}

async function boot() {
  mountAll();

  if (!window.Account) {
    setStatus('The sign-in script did not load. Reload the page.', 'error');
    return;
  }

  try {
    await window.Account.init();
  } catch (error) { /* the session check below handles it */ }

  if (!signedIn()) {
    window.location.replace('signin.html');
    return;
  }

  refs.checkout.addEventListener('click', startCheckout);
  refs.signOut.addEventListener('click', signOut);

  const params = new URLSearchParams(location.search);

  if (params.get('canceled') === '1') {
    setStatus('Payment canceled. You can try again when you are ready.');
  }

  await load();

  if (params.get('success') === '1' && !state.active) {
    poll();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
