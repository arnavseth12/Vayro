/* ==========================================================================
   Blumi — early access form
   Saves the address to the `waitlist` table in Supabase with the publishable
   key. Run supabase/migrations/20261212000000_waitlist.sql first. A repeat
   address counts as success, so nobody sees an error for joining twice.
   ========================================================================== */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TABLE = 'waitlist';

function settings() {
  const config = window.VAYRO_CONFIG || {};
  const url = String(config.supabaseUrl || '').replace(/\/+$/, '');
  const key = String(config.supabaseKey || '');
  return url && key ? { url, key } : null;
}

/* Where the visitor came from, so the list shows which channel works.
   `?utm_source=reddit` or `?ref=reddit` wins; then the referring host. */
function source() {
  const params = new URLSearchParams(window.location.search);
  const named = params.get('utm_source') || params.get('ref');
  if (named) return named.trim().toLowerCase().slice(0, 80);

  try {
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    if (host && host !== window.location.hostname) {
      return host.replace(/^www\./, '').slice(0, 80);
    }
  } catch (error) {}

  return 'direct';
}

async function save(email) {
  const config = settings();
  if (!config) throw new Error('Join the list is not set up in this copy of Blumi.');

  const response = await fetch(`${config.url}/rest/v1/${TABLE}`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({ email, source: source() })
  });

  /* 409 = this email is already on the list. That is a fine outcome. */
  if (response.ok || response.status === 409) return;

  throw new Error('Could not save that email. Try again in a moment.');
}

export function initWaitlist() {
  const form = document.getElementById('accessForm');
  const wrap = document.getElementById('accessFormWrap');
  const input = document.getElementById('accessEmail');
  const error = document.getElementById('accessError');
  const done = wrap?.querySelector('.access__done');
  const doneEmail = document.getElementById('accessDoneEmail');
  const button = form?.querySelector('button[type="submit"]');

  if (!form || !wrap || !input) return;

  function setError(message) {
    if (!error) return;
    error.textContent = message;
    error.classList.toggle('is-on', Boolean(message));
    form.classList.toggle('is-error', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function setBusy(busy) {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? 'Joining…' : 'Join the list';
  }

  input.addEventListener('input', () => setError(''));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = input.value.trim().toLowerCase();

    if (!value) {
      setError('Add your email first');
      input.focus();
      return;
    }

    if (!EMAIL.test(value)) {
      setError('That email does not look complete');
      input.focus();
      return;
    }

    setError('');
    setBusy(true);

    try {
      await save(value);
    } catch (problem) {
      setBusy(false);
      setError(problem instanceof Error ? problem.message : 'Could not save that email.');
      return;
    }

    setBusy(false);
    if (doneEmail) doneEmail.textContent = value;
    wrap.classList.add('is-done');

    if (done instanceof HTMLElement) {
      done.setAttribute('tabindex', '-1');
      done.focus({ preventScroll: true });
    }
  });
}
