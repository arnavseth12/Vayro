/* ==========================================================================
   Blumi — accessibility helpers
   Small, quiet fixes that a static page cannot make by itself.

   1. A polite live region, so a screen reader hears a change of view.
   2. The skip link works: its target can take focus.
   3. The browser tab says which view is open.
   ========================================================================== */

(function () {
  'use strict';

  var VIEW_TITLES = {
    viewHome: 'Today',
    viewConnections: 'Connections',
    viewAccount: 'Account',
    viewWeek: 'Week'
  };

  var region = null;

  function statusRegion() {
    if (region && document.contains(region)) return region;

    region = document.createElement('div');
    region.id = 'a11yStatus';
    region.className = 'visually-hidden';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    document.body.append(region);

    return region;
  }

  function say(text) {
    if (!text) return;
    var node = statusRegion();
    /* Clear first, so the same words twice are still spoken twice. */
    node.textContent = '';
    window.setTimeout(function () {
      node.textContent = text;
    }, 60);
  }

  /* ---- 1. A skip link needs a target that can take focus --------------- */

  function wireSkipLinks() {
    var links = document.querySelectorAll('.skip-link');

    Array.prototype.forEach.call(links, function (link) {
      var id = String(link.getAttribute('href') || '').replace('#', '');
      if (!id) return;

      var target = document.getElementById(id);
      if (!target) return;

      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');

      link.addEventListener('click', function () {
        window.setTimeout(function () {
          target.focus();
        }, 0);
      });
    });
  }

  /* ---- 2. Announce a change of view in the app ------------------------- */

  function watchViews() {
    var views = Array.prototype.slice.call(document.querySelectorAll('.app-view'));
    if (!views.length) return;

    var shown = views.filter(function (view) { return !view.hidden; })[0] || views[0];
    var last = shown;

    /* Keep the tab title useful from the first load, too. */
    if (shown && VIEW_TITLES[shown.id]) document.title = 'Blumi — ' + VIEW_TITLES[shown.id];

    function labelFor(view) {
      if (!view) return '';
      if (VIEW_TITLES[view.id]) return VIEW_TITLES[view.id];

      var head = view.querySelector('h1, h2');
      var text = head ? head.textContent.replace(/\s+/g, ' ').trim() : '';
      return text || 'Page';
    }

    var observer = new MutationObserver(function () {
      var open = views.filter(function (view) { return !view.hidden; })[0];
      if (!open || open === last) return;

      last = open;
      document.title = 'Blumi — ' + labelFor(open);
      say(labelFor(open) + ' view');
    });

    views.forEach(function (view) {
      observer.observe(view, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  /* ---- start ---------------------------------------------------------- */

  function start() {
    wireSkipLinks();
    watchViews();
    statusRegion();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
