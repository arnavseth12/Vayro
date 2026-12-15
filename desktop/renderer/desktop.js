/* ==========================================================================
   Blumi — desktop bridge (Windows app only)
   Loaded by desktop/preload.cjs inside the app window. It forwards the day's
   plan to the main process for tray text, morning notes and next-step notes,
   and adds the desktop rows to the Account view.
   ========================================================================== */

(function () {
  'use strict';

  const api = window.blumiDesktop;
  if (!api) return;
  if (!/\/app\.html$/.test(location.pathname)) return;

  /* ---- plan events from js/today.js -------------------------------------- */

  window.addEventListener('blumi:plan', (event) => {
    try {
      api.planUpdate(event.detail || {});
    } catch (error) { /* nothing to do */ }
  });

  api.onPlanNow(() => {
    window.dispatchEvent(new CustomEvent('blumi:plan-now'));
  });

  /* ---- account rows ------------------------------------------------------ */

  const onOff = (value) => (value ? 'On' : 'Off');

  function buildRow(title, text, buttonText) {
    const wrap = document.createElement('div');
    wrap.className = 'account__row';
    wrap.dataset.desktopRow = 'true';

    const copy = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const span = document.createElement('span');
    span.textContent = text;
    copy.append(strong, span);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pill';
    button.textContent = buttonText;

    wrap.append(copy, button);
    return { wrap, span, button };
  }

  let settings = null;
  let morningRow = null;
  let notesRow = null;

  function applyLabels() {
    if (!settings) return;
    for (const key of ['openAtLogin', 'morningPlan', 'nextReminders']) {
      const button = document.querySelector(`[data-desktop-row="${key}"] .pill`);
      if (button) {
        button.textContent = onOff(settings[key]);
        button.setAttribute('aria-pressed', settings[key] ? 'true' : 'false');
      }
    }
    if (morningRow) {
      morningRow.span.textContent = `Plans your day at ${settings.morningTime} and sends a note.`;
    }
    if (notesRow) {
      notesRow.span.textContent = `A note ${settings.remindBefore} minutes before each block starts.`;
    }
  }

  async function refreshSettings() {
    try {
      settings = await api.getSettings();
    } catch (error) {
      settings = null;
    }
    applyLabels();
  }

  async function addRows() {
    const rows = document.querySelector('.account__rows');
    if (!rows || rows.querySelector('[data-desktop-row]')) return;

    try {
      settings = await api.getSettings();
    } catch (error) {
      return;
    }
    if (!settings) return;

    const toggle = (key, title, text) => {
      const row = buildRow(title, text, onOff(settings[key]));
      row.wrap.dataset.desktopRow = key;
      row.button.setAttribute('aria-pressed', settings[key] ? 'true' : 'false');
      row.button.addEventListener('click', async () => {
        const next = await api.setSetting(key, !settings[key]);
        if (next) settings = next;
        applyLabels();
      });
      return row;
    };

    const startupRow = toggle(
      'openAtLogin',
      'Start with Windows',
      'Opens Blumi in the tray when you sign in.'
    );
    morningRow = toggle(
      'morningPlan',
      'Morning plan',
      `Plans your day at ${settings.morningTime} and sends a note.`
    );
    notesRow = toggle(
      'nextReminders',
      'Next-step notes',
      `A note ${settings.remindBefore} minutes before each block starts.`
    );

    const testRow = buildRow(
      'Send a test note',
      'Check that Windows shows Blumi notes.',
      'Send'
    );
    testRow.wrap.dataset.desktopRow = 'testNote';
    testRow.button.addEventListener('click', async () => {
      testRow.button.disabled = true;
      let ok = false;
      try {
        ok = await api.testNote();
      } catch (error) {
        ok = false;
      }
      testRow.button.textContent = ok ? 'Sent' : 'Blocked';
      window.setTimeout(() => {
        testRow.button.disabled = false;
        testRow.button.textContent = 'Send';
      }, 1800);
    });

    const anchor = rows.querySelector('.account__row');
    const inserts = [startupRow.wrap, morningRow.wrap, notesRow.wrap, testRow.wrap];
    if (anchor) anchor.after(...inserts);
    else rows.append(...inserts);

    applyLabels();
  }

  api.onSettings((next) => {
    if (!next) return;
    settings = next;
    applyLabels();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addRows, { once: true });
  } else {
    addRows();
  }
})();
