/* ==========================================================================
   Blumi — membership
   The Stripe Payment Link takes the card. The webhook writes the subscription.
   This page reads that row and opens the app only when it is active.

   Two prices: $9 a month, or $79 a year. The yearly checkout needs its own
   Stripe Payment Link (stripeAnnualLink in js/config.js). If that link is not
   set, the page says so. It never sends a yearly buyer to the monthly price.
   ========================================================================== */

import { mountAll } from './mascot.js';

const ACTIVE = new Set(['active', 'trialing']);
const POLL_MS = 2000;
const POLL_TRIES = 20;

const YEARLY_NOTE = 'The yearly link is not set up yet. Monthly is ready.';

const PLANS = {
  monthly: {
    amount: '$9',
    period: 'a month',
    then: 'then $9 a month',
    note: 'Cancel any time.',
    label: 'Start subscription'
  },
  annual: {
    amount: '$79',
    period: 'a year',
    then: 'then $79 a year',
    /* 79 / 12 = 6.58. Paying monthly for a year is $108, so $79 saves $29. */
    note: '$79 a year · about $6.58 a month · two months free',
    label: 'Start subscription'
  }
};

const state = {
  active: false,
  busy: false,
  polling: false,
  tries: 0,
  plan: 'monthly'
};

const refs = {
  status: document.getElementById('billingStatus'),
  checkout: document.getElementById('checkoutBtn'),
  openApp: document.getElementById('openApp'),
  signOut: document.getElementById('signOutBtn'),
  switch: document.getElementById('planSwitch'),
  planButtons: Array.from(document.querySelectorAll('#planSwitch [data-plan]')),
  priceAmount: document.getElementById('priceAmount'),
  pricePeriod: document.getElementById('pricePeriod'),
  priceNote: document.getElementById('priceNote'),
  planNote: document.getElementById('planNote'),
  trialLine: document.getElementById('trialLine'),
  trialThen: document.getElementById('trialThen'),
  trialFine: document.getElementById('trialFine'),
  paidBlock: document.getElementById('paidPricing')
};

const signedIn = () => Boolean(window.Account && window.Account.signedIn);

/* The trial length lives on the Stripe price. Set trialDays: 0 in js/config.js
   if the price has no trial, and the page stops promising one. */
function trialDays() {
  const raw = window.VAYRO_CONFIG?.trialDays;
  const value = Number(raw == null ? 7 : raw);
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function monthlyLink() {
  return String(window.VAYRO_CONFIG?.stripePaymentLink || '').trim();
}

function annualLink() {
  return String(window.VAYRO_CONFIG?.stripeAnnualLink || '').trim();
}

function isPlanReady(plan = state.plan) {
  return plan === 'annual' ? Boolean(annualLink()) : Boolean(monthlyLink());
}

function setStatus(message, kind = '') {
  refs.status.textContent = message || '';
  refs.status.classList.toggle('is-error', kind === 'error');
  refs.status.classList.toggle('is-ok', kind === 'ok');
}

function setPlanNote(message) {
  refs.planNote.textContent = message || '';
  refs.planNote.hidden = !message;
}

function setBusy(value) {
  state.busy = value;
  labelCheckout();
}

function labelCheckout() {
  const plan = PLANS[state.plan];
  /* Monthly with no link stays clickable, so the page can say so plainly.
     Yearly with no link is disabled, because the monthly price is not it. */
  const blocked = state.plan === 'annual' && !annualLink();
  refs.checkout.disabled = state.busy || blocked;

  if (state.busy) {
    refs.checkout.textContent = 'Please wait…';
    return;
  }

  refs.checkout.textContent = blocked ? 'Yearly not ready' : plan.label;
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

/* ---- the two prices ----------------------------------------------------- */

function renderPlan() {
  const plan = PLANS[state.plan];
  const days = trialDays();

  if (refs.paidBlock) refs.paidBlock.hidden = false;

  refs.planButtons.forEach((button) => {
    const on = button.dataset.plan === state.plan;
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('is-active', on);
  });

  refs.priceAmount.textContent = plan.amount;
  refs.pricePeriod.textContent = plan.period;
  refs.priceNote.textContent = plan.note;

  refs.trialLine.hidden = days === 0;
  refs.trialFine.hidden = days === 0;
  if (days > 0) {
    refs.trialLine.querySelector('.billing-trial__badge').textContent = `${days} days free`;
    refs.trialThen.textContent = plan.then;
  }

  setPlanNote(state.plan === 'annual' && !annualLink() ? YEARLY_NOTE : '');
  labelCheckout();
}

function render() {
  /* Open beta: with no payment link, this page opens the app instead of
     stopping at a button that cannot take money. */
  if (!planLink('monthly')) {
    refs.openApp.hidden = false;
    refs.checkout.hidden = true;
    refs.trialLine.hidden = true;
    refs.trialFine.hidden = true;
    if (refs.paidBlock) refs.paidBlock.hidden = true;
    setStatus('Blumi is free while it is in beta. The app is open.', 'ok');
    return;
  }

  if (refs.paidBlock) refs.paidBlock.hidden = false;
  refs.openApp.hidden = !state.active;
  refs.checkout.hidden = state.active;
  labelCheckout();

  if (state.active) {
    setStatus('Your membership is active.', 'ok');
    return;
  }

  setStatus('Start your membership to open Blumi.');
}

function selectPlan(name, { updateUrl = true } = {}) {
  if (!PLANS[name] || name === state.plan) {
    renderPlan();
    return;
  }

  state.plan = name;
  renderPlan();

  if (updateUrl) {
    try {
      const url = new URL(window.location.href);
      if (name === 'annual') url.searchParams.set('plan', 'annual');
      else url.searchParams.delete('plan');
      window.history.replaceState(null, '', url.toString());
    } catch (error) { /* the choice still holds on this page */ }
  }
}

function bindPlanSwitch() {
  refs.planButtons.forEach((button) => {
    button.addEventListener('click', () => selectPlan(button.dataset.plan));
  });

  refs.switch?.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const order = ['monthly', 'annual'];
    const index = order.indexOf(state.plan);
    const next = order[(index + (event.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
    selectPlan(next);
    refs.planButtons.find((button) => button.dataset.plan === next)?.focus();
  });
}

/* ---- checkout ----------------------------------------------------------- */

async function load() {
  try {
    const row = await getSubscription();
    state.active = isActive(row);
    render();

    /* A buyer who came back from Checkout must still read why they are here.
       The generic line from render() would otherwise hide it. */
    if (!state.active && new URLSearchParams(location.search).get('canceled') === '1') {
      setStatus('Payment canceled. You can try again when you are ready.');
    }

    if (state.active) {
      window.setTimeout(() => window.location.replace('app.html'), 700);
    }
  } catch (error) {
    setStatus(error.message || 'Could not check your membership.', 'error');
  }
}

function planLink(plan) {
  const annual = annualLink();
  const monthly = monthlyLink();
  const base = plan === 'annual' ? annual || monthly : monthly;
  if (!base) return '';

  try {
    const url = new URL(base);
    /* No yearly link yet: keep the plan in the link so it can be read later. */
    if (plan === 'annual' && !annual) url.searchParams.set('plan', 'annual');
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

  if (!isPlanReady()) {
    setPlanNote(YEARLY_NOTE);
    return;
  }

  const url = planLink(state.plan);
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
  if (!window.VAYRO_CONFIG?.paymentsOn) {
    window.location.replace('app.html');
    return;
  }

  mountAll();
  bindPlanSwitch();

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
  selectPlan(params.get('plan') === 'annual' ? 'annual' : 'monthly', { updateUrl: false });
  renderPlan();
  render();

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