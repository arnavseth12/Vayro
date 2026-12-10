/* ==========================================================================
   Blumi — navigation
   ========================================================================== */

export function initNav() {
  const nav = document.getElementById('nav');
  const burger = document.getElementById('navBurger');
  const sheet = document.getElementById('navSheet');
  const main = document.getElementById('main');
  const footer = document.querySelector('.footer');
  const links = Array.from(document.querySelectorAll('.nav__link'));
  const sections = Array.from(document.querySelectorAll('main section[id]'));

  if (!nav) return;

  function markActive() {
    const line = window.innerHeight * 0.36;
    let current = '';

    sections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      if (rect.top <= line && rect.bottom > line) current = section.id;
    });

    links.forEach((link) => {
      const isActive = Boolean(current) && link.getAttribute('href') === `#${current}`;
      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function onScroll() {
    markActive();
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---- mobile menu ----------------------------------------------------- */

  function setSheet(open) {
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('nav-locked', open);
    main?.toggleAttribute('inert', open);
    footer?.toggleAttribute('inert', open);
    if (burger) {
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
  }

  if (burger) {
    burger.addEventListener('click', () => setSheet(!nav.classList.contains('is-open')));
  }

  if (sheet) {
    sheet.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setSheet(false));
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setSheet(false);
      burger?.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && nav.classList.contains('is-open')) setSheet(false);
  }, { passive: true });
}
