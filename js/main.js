/* ==========================================================================
   Blumi — boot
   ========================================================================== */

import { mountAll } from './mascot.js';
import { initNav } from '../js copy/nav.js';
import { initReveal } from '../js copy/reveal.js';
import { initPlan } from '../js copy/plan.js';
import { initWaitlist } from '../js copy/waitlist.js';

function boot() {
  mountAll();
  initNav();
  initReveal();
  initPlan();
  initWaitlist();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
