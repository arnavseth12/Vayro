/* ==========================================================================
   Blumi — early access form
   This is a design preview: the form checks the address and shows the success
   state, but does not send anything anywhere.
   ========================================================================== */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initWaitlist() {
  const form = document.getElementById('accessForm');
  const wrap = document.getElementById('accessFormWrap');
  const input = document.getElementById('accessEmail');
  const error = document.getElementById('accessError');
  const done = wrap?.querySelector('.access__done');

  if (!form || !wrap || !input) return;

  function setError(message) {
    if (!error) return;
    error.textContent = message;
    error.classList.toggle('is-on', Boolean(message));
    form.classList.toggle('is-error', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  input.addEventListener('input', () => setError(''));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim();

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
    wrap.classList.add('is-done');

    if (done instanceof HTMLElement) {
      done.setAttribute('tabindex', '-1');
      done.focus({ preventScroll: true });
    }
  });
}
