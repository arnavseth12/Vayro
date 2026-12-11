/* Blumi — light and dark theme. The choice stays in this browser. */

(function () {
  var KEY = 'blumi-theme';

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
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#17130f' : '#f7eee6');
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

  apply(current(), false);

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-set-theme]');
    if (!button) return;
    apply(button.getAttribute('data-set-theme'), true);
  });
})();
