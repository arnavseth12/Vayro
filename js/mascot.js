/* ==========================================================================
   Blumi — the mark
   Half a sun masked by the horizon, with its reflection below. Flat, two
   colours: the sun takes --sun, the horizon takes the text colour.
   ========================================================================== */

const MARK = `
  <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path class="blumi__sun" d="M6.5 20.5a9.5 9.5 0 0 1 19 0z"/>
    <rect x="3" y="22.5" width="26" height="2.5" rx="1.25" fill="currentColor"/>
    <rect x="9" y="27" width="14" height="2" rx="1" fill="currentColor" opacity="0.35"/>
  </svg>
`;

export function createBlumi(host, { size } = {}) {
  if (!host || host.dataset.mascotReady === '1') return host;

  host.dataset.mascotReady = '1';
  host.classList.add('blumi');
  host.setAttribute('aria-hidden', 'true');
  host.style.setProperty('--size', `${Number(size || host.dataset.size || 120)}px`);
  host.innerHTML = MARK;
  return host;
}

export function mountAll(root = document) {
  return Array.from(root.querySelectorAll('[data-mascot]')).map((host) =>
    createBlumi(host, { size: host.dataset.size })
  );
}
