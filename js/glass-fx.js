/* ==========================================================================
   Blumi — glass motion
   Two small jobs, both optional:
     1. a soft light that follows the pointer inside the glass (iOS style)
     2. the nav bar becomes a compact glass pill once the page scrolls
   Classic script: no imports, so it can load before the page modules.
   Cost: one passive listener, one frame per move, no new elements.
   ========================================================================== */

(function () {
  var LIT = [
    '.nav',
    '.demo',
    '.glass-shell > .sheet',
    '.auth-shell > .auth-card',
    '.glass-shell--window > .plan__window',
    '.step',
    '.pill',
    '.theme-switch'
  ].join(',');

  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- 1. the light ---------------------------------------------------- */

  var lit = null;       /* the element that holds the light now */
  var frame = 0;        /* pending requestAnimationFrame id */
  var point = null;     /* the latest pointer position */
  var box = null;       /* cached rect of the lit element */

  function measure(element) {
    var rect = element.getBoundingClientRect();
    box = {
      element: element,
      left: rect.left,
      top: rect.top,
      width: rect.width || 1,
      height: rect.height || 1
    };
  }

  function paint() {
    frame = 0;
    if (!point) return;

    if (!box || box.element !== point.element) measure(point.element);

    var x = ((point.x - box.left) / box.width) * 100;
    var y = ((point.y - box.top) / box.height) * 100;
    point.element.style.setProperty('--mx', x.toFixed(1) + '%');
    point.element.style.setProperty('--my', y.toFixed(1) + '%');
  }

  function clear() {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    point = null;
    box = null;
    if (!lit) return;
    lit.classList.remove('glass-lit');
    lit.style.removeProperty('--mx');
    lit.style.removeProperty('--my');
    lit = null;
  }

  function onMove(event) {
    if (!fine.matches || calm.matches) return;

    var target = event.target;
    var element = target && target.closest ? target.closest(LIT) : null;

    if (!element) {
      clear();
      return;
    }

    if (element !== lit) {
      if (lit) {
        lit.classList.remove('glass-lit');
        lit.style.removeProperty('--mx');
        lit.style.removeProperty('--my');
      }
      lit = element;
      lit.classList.add('glass-lit');
      box = null;
    }

    point = { element: element, x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(paint);
  }

  if (fine.matches && !calm.matches) {
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', clear);
    window.addEventListener('scroll', function () { box = null; }, { passive: true });
    window.addEventListener('resize', function () { box = null; }, { passive: true });
    window.addEventListener('blur', clear);
  }

  if (calm.addEventListener) {
    calm.addEventListener('change', function () {
      if (calm.matches) clear();
    });
  }

  /* ---- 2. the nav pill ------------------------------------------------- */

  var nav = document.getElementById('nav');
  var condensed = false;

  function onScroll() {
    if (!nav) return;
    var scrolled = (window.scrollY || document.documentElement.scrollTop || 0) > 24;
    /* An open mobile menu needs the full bar, so keep it wide. */
    var want = scrolled && !nav.classList.contains('is-open');
    if (want === condensed) return;
    condensed = want;
    nav.classList.toggle('is-condensed', want);
  }

  if (nav) {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('click', function () { window.setTimeout(onScroll, 0); });
    onScroll();
  }

  /* ---- 3. the tab lens -------------------------------------------------
     One glass lens slides under the active tab in the app tabs and the dock.
     The tab buttons are made by today.js, so watch for them to appear. */

  function tabLens(container) {
    if (!container || container.querySelector('.tab-lens')) return;

    var lens = document.createElement('span');
    lens.className = 'tab-lens';
    lens.setAttribute('aria-hidden', 'true');
    container.prepend(lens);

    var pending = 0;

    function place() {
      pending = 0;
      var active = container.querySelector('.is-active');
      if (!active || !active.offsetWidth) {
        container.classList.remove('has-lens');
        return;
      }
      var outer = container.getBoundingClientRect();
      var inner = active.getBoundingClientRect();
      container.style.setProperty('--lens-x', (inner.left - outer.left) + 'px');
      container.style.setProperty('--lens-w', inner.width + 'px');
      container.classList.add('has-lens');
    }

    function queue() {
      if (pending) return;
      pending = requestAnimationFrame(place);
    }

    place();
    requestAnimationFrame(function () { container.classList.add('lens-ready'); });

    container.addEventListener('click', queue);
    window.addEventListener('resize', queue, { passive: true });

    if (window.MutationObserver) {
      new MutationObserver(queue).observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'hidden', 'aria-current']
      });
    }
  }

  var tabStops = document.querySelectorAll('.app-tabs, .app-dock');
  for (var i = 0; i < tabStops.length; i += 1) tabLens(tabStops[i]);

  /* Let other scripts ask for a fresh measure after they change the page. */
  window.BlumiGlass = {
    refresh: function () {
      box = null;
      onScroll();
    }
  };
})();
