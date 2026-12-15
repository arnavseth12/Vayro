'use strict';

/* Runs before every page in the Blumi window. Only pages served from the
   app's own local address get the desktop bridge. External pages (Google
   sign-in, and so on) never see it. */

const { contextBridge, ipcRenderer } = require('electron');

const isLocal = location.protocol === 'http:' && location.hostname === '127.0.0.1';

if (isLocal) {
  contextBridge.exposeInMainWorld('blumiDesktop', {
    isDesktop: true,
    appInfo: () => ipcRenderer.invoke('app:info'),
    getSettings: () => ipcRenderer.invoke('settings:get'),
    setSetting: (key, value) => ipcRenderer.invoke('settings:set', { [key]: value }),
    onSettings: (callback) => {
      const handler = (_event, next) => callback(next);
      ipcRenderer.on('settings:changed', handler);
      return () => ipcRenderer.removeListener('settings:changed', handler);
    },
    onPlanNow: (callback) => {
      const handler = () => callback();
      ipcRenderer.on('plan:now', handler);
      return () => ipcRenderer.removeListener('plan:now', handler);
    },
    planUpdate: (plan) => ipcRenderer.send('plan:update', plan),
    testNote: () => ipcRenderer.invoke('note:test'),
    nextNote: () => ipcRenderer.invoke('note:next')
  });

  window.addEventListener('DOMContentLoaded', () => {
    const script = document.createElement('script');
    script.src = 'js/desktop.js';
    document.head.append(script);
  });
}
