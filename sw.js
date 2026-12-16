/* ==========================================================================
   Blumi — service worker
   Keeps the app shell so the app opens without a network.
   Freshness wins: same-origin requests go to the network first, and the cache
   is only the fallback. A CSS or JS edit shows on the next load, not one load
   later. Cross-origin calls (Supabase, Stripe) are never cached.
   ========================================================================== */

const VERSION = 'blumi-v8';
const SHELL_CACHE = `${VERSION}-shell`;

const SHELL = [
  './',
  'index.html',
  'app.html',
  'signin.html',
  'billing.html',
  'rewards.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/base.css',
  'css/nav.css',
  'css/hero.css',
  'css/steps.css',
  'css/plan.css',
  'css/reading.css',
  'css/privacy.css',
  'css/closing.css',
  'css/mascot.css',
  'css/today.css',
  'css/signin.css',
  'css/billing.css',
  'css/glass.css',
  'css/theme.css',
  'css/planner.css',
  'css/site.css',
  'css/backdrop.css',
  'css/rewards.css',
  'js/config.js',
  'js/account.js',
  'js/rewards-client.js',
  'js/rewards.js',
  'js/theme.js',
  'js/main.js',
  'js/nav.js',
  'js/today.js',
  'js/mascot.js',
  'js/liquid-glass.js',
  'js/site.js',
  'assets/icons.svg',
  'assets/favicon.svg',
  'assets/icon.svg',
  'privacy.html',
  'terms.html',
  'cookies.html',
  'refund.html',
  'accessibility.html',
  'numbers.html',
  'welcome.html',
  '404.html',
  'assets/fonts/schibsted-grotesk.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      /* One missing file must not block the install, so each file is added
         on its own and failures are ignored. */
      await Promise.all(
        SHELL.map((file) => cache.add(new Request(file, { cache: 'reload' })).catch(() => {}))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('blumi-') && name !== SHELL_CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

function sameOrigin(url) {
  return url.origin === self.location.origin;
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) || (await cache.match(request));
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const fallback = await cache.match('index.html');
      if (fallback) return fallback;
    }
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;

  /* Only GET is cacheable. Never cache a write. */
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }

  /* Supabase, Stripe, fonts from elsewhere: leave the network alone. */
  if (!sameOrigin(url)) return;

  event.respondWith(networkFirst(request));
});