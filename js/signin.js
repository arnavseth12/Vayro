/* ==========================================================================
   Blumi — sign in
   Email and password, or Google. The session is kept in this browser.
   ========================================================================== */

import { mountAll } from './mascot.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MODES = {
  signin: {
    title: 'Welcome to Blumi',
    sub: 'Your day and your replies, ready for you',
    submit: 'Sign in',
    email: true,
    password: true,
    social: true,
    modeBtn: 'Create an account',
    forgot: true,
    back: false,
    fine: 'Free while we test. Read-only apps.',
    passwordLabel: 'Password',
    passwordAuto: 'current-password'
  },
  signup: {
    title: 'Create your account',
    sub: 'One calm plan for today, from the apps you already use',
    submit: 'Create account',
    email: true,
    password: true,
    social: true,
    modeBtn: 'I have an account',
    forgot: false,
    back: false,
    fine: 'Free while we test. Read-only apps.',
    passwordLabel: 'Password (8+ characters)',
    passwordAuto: 'new-password'
  },
  reset: {
    title: 'Reset your password',
    sub: 'We will email you a link to set a new one',
    submit: 'Send reset link',
    email: true,
    password: false,
    social: false,
    modeBtn: '',
    forgot: false,
    back: true,
    fine: 'Check the inbox for this address.',
    passwordLabel: 'Password',
    passwordAuto: 'current-password'
  },
  newpass: {
    title: 'Set a new password',
    sub: 'Choose a new password for your account',
    submit: 'Save password',
    email: false,
    password: true,
    social: false,
    modeBtn: '',
    forgot: false,
    back: true,
    fine: 'Use at least 8 characters.',
    passwordLabel: 'New password',
    passwordAuto: 'new-password'
  }
};

let mode = 'signin';
let busy = false;

const refs = {
  title: document.getElementById('authTitle'),
  sub: document.getElementById('authSub'),
  form: document.getElementById('authForm'),
  emailField: document.getElementById('emailField'),
  email: document.getElementById('authEmail'),
  passwordField: document.getElementById('passwordField'),
  password: document.getElementById('authPassword'),
  passwordLabel: document.getElementById('passwordLabel'),
  message: document.getElementById('authMsg'),
  submit: document.getElementById('authSubmit'),
  social: document.getElementById('authSocial'),
  modeBtn: document.getElementById('modeBtn'),
  forgotBtn: document.getElementById('forgotBtn'),
  backBtn: document.getElementById('backBtn'),
  fine: document.getElementById('authFine')
};

function setMessage(message, error = false) {
  refs.message.textContent = message || '';
  refs.message.classList.toggle('is-error', Boolean(error));
}

function setBusy(value) {
  busy = value;
  refs.submit.disabled = value;
  refs.submit.textContent = value ? 'Please wait…' : MODES[mode].submit;
  refs.social.querySelectorAll('button').forEach((button) => {
    button.disabled = value;
  });
}

function syncProviders() {
  if (!refs.social || !window.Account) return;
  const enabled = new Set(window.Account.providers ? window.Account.providers() : []);
  let shown = 0;
  refs.social.querySelectorAll('[data-provider]').forEach((button) => {
    const on = enabled.has(button.dataset.provider);
    button.hidden = !on;
    if (on) shown += 1;
  });
  return shown;
}

function setMode(next, focus = true) {
  mode = next;
  const config = MODES[mode];

  refs.title.textContent = config.title;
  refs.sub.textContent = config.sub;
  refs.fine.textContent = config.fine;
  refs.submit.textContent = config.submit;

  refs.emailField.hidden = !config.email;
  refs.passwordField.hidden = !config.password;
  const shown = syncProviders();
  refs.social.hidden = !config.social || shown === 0;

  refs.modeBtn.hidden = !config.modeBtn;
  refs.modeBtn.textContent = config.modeBtn || '';
  refs.forgotBtn.hidden = !config.forgot;
  refs.backBtn.hidden = !config.back;

  refs.passwordLabel.textContent = config.passwordLabel;
  refs.password.autocomplete = config.passwordAuto;

  refs.email.removeAttribute('aria-invalid');
  refs.password.removeAttribute('aria-invalid');
  setMessage('');

  if (!focus) return;
  if (config.email) refs.email.focus({ preventScroll: true });
  else refs.password.focus({ preventScroll: true });
}

function goApp() {
  window.location.replace('app.html');
}

function goBilling() {
  window.location.replace('billing.html');
}

function validEmail() {
  const value = refs.email.value.trim();
  if (!value) {
    refs.email.setAttribute('aria-invalid', 'true');
    setMessage('Add your email first.', true);
    refs.email.focus();
    return '';
  }
  if (!EMAIL.test(value)) {
    refs.email.setAttribute('aria-invalid', 'true');
    setMessage('That email does not look complete.', true);
    refs.email.focus();
    return '';
  }
  refs.email.removeAttribute('aria-invalid');
  return value;
}

function validPassword() {
  const value = refs.password.value;
  if (!value) {
    refs.password.setAttribute('aria-invalid', 'true');
    setMessage('Add your password first.', true);
    refs.password.focus();
    return '';
  }
  if (value.length < 8) {
    refs.password.setAttribute('aria-invalid', 'true');
    setMessage('Use at least 8 characters.', true);
    refs.password.focus();
    return '';
  }
  refs.password.removeAttribute('aria-invalid');
  return value;
}

async function submit(event) {
  event.preventDefault();
  if (busy) return;

  if (!window.Account || !window.Account.configured()) {
    setMessage('Sign-in is not set up in this copy.', true);
    return;
  }

  const email = MODES[mode].email ? validEmail() : '';
  if (MODES[mode].email && !email) return;

  const password = MODES[mode].password ? validPassword() : '';
  if (MODES[mode].password && !password) return;

  setBusy(true);
  setMessage('');

  try {
    if (mode === 'signin') {
      await window.Account.password(email, password);
      goApp();
      return;
    }

    if (mode === 'signup') {
      await window.Account.signUp(email, password);
      if (window.Account.signedIn) {
        /* Open beta: no payment link means the new account goes to setup. */
        if (window.VAYRO_CONFIG?.paymentsOn && (window.VAYRO_CONFIG.stripePaymentLink || '').trim()) goBilling();
        else window.location.replace('welcome.html');
        return;
      }
      setMode('signin');
      refs.email.value = email;
      setMessage('Check your email to confirm the account, then sign in.');
      return;
    }

    if (mode === 'reset') {
      await window.Account.resetPassword(email);
      setMessage('Check your inbox for the reset link.');
      return;
    }

    if (mode === 'newpass') {
      await window.Account.updatePassword(password);
      goApp();
      return;
    }
  } catch (error) {
    setMessage(error.message || 'Something went wrong. Try again.', true);
  } finally {
    setBusy(false);
  }
}

function bind() {
  refs.form.addEventListener('submit', submit);

  refs.email.addEventListener('input', () => {
    refs.email.removeAttribute('aria-invalid');
    if (refs.message.classList.contains('is-error')) setMessage('');
  });

  refs.password.addEventListener('input', () => {
    refs.password.removeAttribute('aria-invalid');
    if (refs.message.classList.contains('is-error')) setMessage('');
  });

  refs.modeBtn.addEventListener('click', () => {
    setMode(mode === 'signin' ? 'signup' : 'signin');
  });

  refs.forgotBtn.addEventListener('click', () => {
    setMode('reset');
  });

  refs.backBtn.addEventListener('click', () => {
    setMode('signin');
  });

  refs.social.querySelectorAll('[data-provider]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (busy) return;
      setMessage('');
      setBusy(true);

      try {
        await window.Account.oauth(button.dataset.provider);
      } catch (error) {
        setMessage(error.message || 'That sign-in option did not start.', true);
        setBusy(false);
      }
    });
  });
}

async function boot() {
  mountAll();
  bind();

  const params = new URLSearchParams(location.search);
  if (params.get('mode') === 'signup') setMode('signup');
  else setMode('signin', false);

  if (!window.Account) {
    setMessage('The sign-in script did not load. Reload the page.', true);
    return;
  }

  try {
    const result = await window.Account.init();

    if (result?.error) setMessage(result.error, true);
    else if (result?.recovery) {
      setMode('newpass');
      setMessage('Choose a new password for your account.');
    } else if (result?.signedIn) {
      goApp();
      return;
    } else if (result?.info) {
      setMessage(result.info);
    }
  } catch (error) {
    setMessage(error.message || 'The sign-in link could not finish.', true);
  }

  if (window.Account.signedIn && mode !== 'newpass') goApp();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}