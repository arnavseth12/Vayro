/* ==========================================================================
   Blumi — the plan preview: build the timeline once, and let it replay
   ========================================================================== */

export function initPlan() {
  const win = document.getElementById('planWindow');
  const timeline = document.getElementById('timeline');
  const replay = document.getElementById('planReplay');

  if (!win || !timeline) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function play() {
    timeline.classList.remove('is-live');
    // force the animation to start again
    void timeline.offsetWidth;
    timeline.classList.add('is-live');
  }

  if (reducedMotion) {
    timeline.classList.add('is-live');
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        play();
        observer.disconnect();
      });
    }, { threshold: 0.22 });
    observer.observe(win);
  } else {
    play();
  }

  if (replay) {
    replay.addEventListener('click', () => {
      play();
      timeline.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    });
  }
}
