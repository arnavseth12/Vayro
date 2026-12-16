/* ==========================================================================
   Blumi — scroll reveals
   ========================================================================== */

export function initReveal() {
  // The hero animates with CSS alone; only sections below it wait for scroll.
  const items = Array.from(document.querySelectorAll('[data-reveal]'));
  if (!items.length) return;

  if (!('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-in'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -6% 0px',
  });

  // Anything already on screen stays visible; the rest hides until scrolled to.
  items.forEach((item) => {
    if (item.getBoundingClientRect().top < innerHeight) item.classList.add('is-in');
    else observer.observe(item);
  });
  document.documentElement.classList.add('reveal-on');
}
