'use strict';
// Registers the service worker so Vayro can be installed. Skipped when opened as a plain file.
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline mode unavailable',e)));
