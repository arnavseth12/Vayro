/* ==========================================================================
   Blumi — landing page boot
   The old page asked for files in a "js copy" folder that does not exist.
   These paths are the real files next to this one. If one step fails, the
   rest of the page still shows.
   ========================================================================== */

import { mountAll } from './mascot.js';
import { initNav } from './nav.js';
import { initReveal } from './reveal.js';
import { initPlan } from './plan.js';
import { initWaitlist } from './waitlist.js';

function showAll() {
  document.querySelectorAll('[data-reveal]').forEach((item) => {
    item.classList.add('is-in');
  });
}

function boot() {
  const steps = [mountAll, initNav, initReveal, initPlan, initWaitlist];

  steps.forEach((step) => {
    try {
      step();
    } catch (error) {
      console.error('Blumi page step failed:', error);
      showAll();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
