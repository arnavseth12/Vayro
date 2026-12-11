/* ==========================================================================
   Blumi — the white circle
   Two eyes that follow the pointer, and a blink. Nothing else.
   ========================================================================== */

const tracked = new Set();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0;
let pointerX = 0;
let pointerY = 0;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function markup() {
  return `
    <span class="blumi__face">
      <span class="blumi__eye"></span>
      <span class="blumi__eye"></span>
    </span>
  `;
}

function scheduleBlink(host) {
  if (reducedMotion.matches) return;
  const delay = 2600 + Math.random() * 3600;
  window.setTimeout(() => {
    if (!host.isConnected || reducedMotion.matches) return;
    host.classList.add('is-blinking');
    window.setTimeout(() => host.classList.remove('is-blinking'), 130);
    scheduleBlink(host);
  }, delay);
}

export function createBlumi(host, { size } = {}) {
  if (!host) return host;
  if (host.dataset.mascotReady === '1') return host;

  host.dataset.mascotReady = '1';
  host.classList.add('blumi');
  if (host.dataset.mood) host.classList.add(`mood-${host.dataset.mood}`);
  host.setAttribute('aria-hidden', 'true');

  const px = Number(size || host.dataset.size || 120);
  host.style.setProperty('--size', `${px}px`);
  host.innerHTML = markup();

  tracked.add(host);
  scheduleBlink(host);
  return host;
}

export function mountAll(root = document) {
  return Array.from(root.querySelectorAll('[data-mascot]')).map((host) =>
    createBlumi(host, { size: host.dataset.size })
  );
}

/* ---- eyes --------------------------------------------------------------- */

function writeEyes() {
  frame = 0;

  tracked.forEach((host) => {
    if (!host.isConnected) {
      tracked.delete(host);
      return;
    }

    const rect = host.getBoundingClientRect();
    if (!rect.width) return;

    const nx = clamp((pointerX - (rect.left + rect.width / 2)) / 420, -1, 1);
    const ny = clamp((pointerY - (rect.top + rect.height / 2)) / 420, -1, 1);

    host.style.setProperty('--ex', `${(nx * 0.022).toFixed(4)}em`);
    host.style.setProperty('--ey', `${(ny * 0.012).toFixed(4)}em`);
  });
}

window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || reducedMotion.matches) return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (!frame) frame = requestAnimationFrame(writeEyes);
}, { passive: true });
