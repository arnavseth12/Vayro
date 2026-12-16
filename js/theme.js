/* Blumi — light and dark theme. The choice stays in this browser.
   Once picked in onboarding it is locked (LOCK_KEY): the switch hides and
   clicks on it do nothing.
   A switch fades the colours for 320ms instead of snapping. */

(function () {
  var KEY = 'blumi-theme';
  var LOCK_KEY = 'blumi-theme-locked';
  var FADE_MS = 320;
  var fadeTimer = 0;

  function current() {
    var saved = '';
    try {
      saved = localStorage.getItem(KEY) || '';
    } catch (error) {
      saved = '';
    }
    if (saved === 'dark' || saved === 'light') return saved;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function sync(theme) {
    var buttons = document.querySelectorAll('[data-set-theme]');
    for (var i = 0; i < buttons.length; i += 1) {
      var on = buttons[i].getAttribute('data-set-theme') === theme;
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#141414' : '#f5f3ef');
  }

  /* Fade the colours on <html>. Only during a real switch, never on load,
     and never when the person asked for less motion. */
  function fade() {
    var root = document.documentElement;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    root.classList.add('theme-fading');
    window.clearTimeout(fadeTimer);
    fadeTimer = window.setTimeout(function () {
      root.classList.remove('theme-fading');
    }, FADE_MS);
  }

  function apply(theme, save) {
    document.documentElement.dataset.theme = theme;
    if (save) {
      try {
        localStorage.setItem(KEY, theme);
      } catch (error) {
        /* storage is off: the choice lasts for this page only */
      }
    }
    sync(theme);
  }

  function locked() {
    try {
      return localStorage.getItem(LOCK_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  apply(current(), false);
  if (locked()) document.documentElement.dataset.themeLocked = '';

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-set-theme]');
    if (!button || locked()) return;

    var next = button.getAttribute('data-set-theme');
    if (next === document.documentElement.dataset.theme) return;

    fade();
    apply(next, true);
  });
})();
