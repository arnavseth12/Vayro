/* ==========================================================================
   Blumi — shared site behaviour
   1. Fill the copyright year.
   2. Back-to-top button.
   3. Cookie consent notice (necessary storage only).
   4. Full site search on the pages outside the app.
   The app has its own command palette in js/palette.js.
   ========================================================================== */

(function () {
  'use strict';

  const CONSENT_KEY = 'blumi-cookie-consent-v1';
  const SITE_PAGES = [
    { title: 'Home', kind: 'Page', url: 'index.html' },
    { title: 'How it works', kind: 'Section', url: 'index.html#how' },
    { title: 'The plan', kind: 'Section', url: 'index.html#plan' },
    { title: 'What it reads', kind: 'Section', url: 'index.html#reading' },
    { title: 'Privacy at Blumi', kind: 'Section', url: 'index.html#privacy' },
    { title: 'Numbers', kind: 'Page', url: 'numbers.html' },
    { title: 'Rewards', kind: 'Page', url: 'rewards.html' },
    { title: 'Sign in', kind: 'Page', url: 'signin.html' },
    { title: 'Create an account', kind: 'Page', url: 'signin.html?mode=signup' },
    { title: 'Privacy policy', kind: 'Legal', url: 'privacy.html' },
    { title: 'Terms of service', kind: 'Legal', url: 'terms.html' },
    { title: 'Cookie policy', kind: 'Legal', url: 'cookies.html' },
    { title: 'Refund policy', kind: 'Legal', url: 'refund.html' },
    { title: 'Accessibility statement', kind: 'Legal', url: 'accessibility.html' },
    { title: 'Email Blumi', kind: 'Contact', url: 'mailto:arnavseth26@gmail.com' },
    { title: 'Call Blumi', kind: 'Contact', url: 'tel:+15716042910' }
  ];

  function readConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY) || '';
    } catch (error) {
      return '';
    }
  }

  function writeConsent() {
    try {
      localStorage.setItem(CONSENT_KEY, new Date().toISOString());
    } catch (error) { /* private mode: hide for this visit only */ }
  }

  /* ---- 1. copyright year ------------------------------------------------ */

  function setYear() {
    const year = String(new Date().getFullYear());
    document.querySelectorAll('[data-year]').forEach((node) => {
      node.textContent = year;
    });
  }

  /* ---- 2. back to top --------------------------------------------------- */

  function initBackTop() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'backtop';
    button.setAttribute('aria-label', 'Back to top');
    button.textContent = '↑ Top';
    button.hidden = true;

    button.addEventListener('click', () => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      const main = document.getElementById('main') || document.querySelector('main');
      if (main) main.focus({ preventScroll: true });
    });

    document.body.append(button);

    const update = () => {
      const show = window.scrollY > 420;
      button.hidden = false;
      button.classList.toggle('is-on', show);
    };

    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ---- 3. cookie consent ------------------------------------------------ */

  function initCookieNotice() {
    if (readConsent()) return;

    const bar = document.createElement('div');
    bar.className = 'cookie-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookie notice');

    const text = document.createElement('p');
    text.append(
      'Blumi uses only necessary local storage to keep you signed in and remember your theme. ',
      'No advertising or analytics cookies are set. '
    );
    const policy = document.createElement('a');
    policy.href = 'cookies.html';
    policy.textContent = 'Read the Cookie policy';
    text.append(policy, '.');

    const accept = document.createElement('button');
    accept.type = 'button';
    accept.className = 'btn btn--primary btn--small';
    accept.textContent = 'OK, got it';
    accept.addEventListener('click', () => {
      writeConsent();
      bar.remove();
    });

    bar.append(text, accept);
    document.body.append(bar);
  }

  /* ---- 4. site search --------------------------------------------------- */

  function initSiteSearch() {
    const backdrop = document.createElement('div');
    backdrop.className = 'site-search-backdrop';
    backdrop.hidden = true;

    const dialog = document.createElement('div');
    dialog.className = 'site-search';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Search the site');

    const head = document.createElement('div');
    head.className = 'site-search__head';

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1.8');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('aria-hidden', 'true');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '11');
    circle.setAttribute('cy', '11');
    circle.setAttribute('r', '6.5');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', 'M16 16l4 4');
    icon.append(circle, line);

    const input = document.createElement('input');
    input.type = 'search';
    input.id = 'siteSearchInput';
    input.placeholder = 'Search pages and help…';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Search the site');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'siteSearchList');
    input.setAttribute('aria-autocomplete', 'list');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'site-search__close';
    close.textContent = 'Esc';

    head.append(icon, input, close);

    const list = document.createElement('ul');
    list.className = 'site-search__list';
    list.id = 'siteSearchList';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Search results');

    const empty = document.createElement('p');
    empty.className = 'site-search__empty';
    empty.hidden = true;
    empty.setAttribute('role', 'status');

    dialog.append(head, list, empty);
    backdrop.append(dialog);
    document.body.append(backdrop);

    let matches = [];
    let active = 0;
    let opener = null;

    function select(index) {
      if (!matches.length) {
        input.removeAttribute('aria-activedescendant');
        return;
      }
      const total = matches.length;
      active = ((index % total) + total) % total;
      Array.from(list.children).forEach((node, position) => {
        node.setAttribute('aria-selected', position === active ? 'true' : 'false');
      });
      input.setAttribute('aria-activedescendant', 'siteSearchItem-' + active);
    }

    function go(entry) {
      if (!entry) return;
      closeSearch();
      if (entry.url.startsWith('#')) {
        window.location.hash = entry.url;
      } else {
        window.location.href = entry.url;
      }
    }

    function render() {
      const query = input.value.trim().toLowerCase();
      matches = SITE_PAGES.filter((entry) => {
        if (!query) return true;
        return (entry.title + ' ' + entry.kind).toLowerCase().includes(query);
      });

      list.replaceChildren();
      matches.forEach((entry, index) => {
        const item = document.createElement('li');
        item.className = 'site-search__item';
        item.id = 'siteSearchItem-' + index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');

        const title = document.createElement('span');
        title.textContent = entry.title;
        const kind = document.createElement('span');
        kind.className = 'site-search__kind';
        kind.textContent = entry.kind;
        item.append(title, kind);

        item.addEventListener('click', () => go(entry));
        list.append(item);
      });

      empty.hidden = matches.length > 0;
      empty.textContent = matches.length ? '' : 'No pages match that search.';
      select(0);
    }

    function openSearch(trigger) {
      opener = trigger || document.activeElement;
      backdrop.hidden = false;
      input.value = '';
      render();
      input.focus();
      document.documentElement.classList.add('site-search-lock');
    }

    function closeSearch() {
      if (backdrop.hidden) return;
      backdrop.hidden = true;
      document.documentElement.classList.remove('site-search-lock');
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
        opener.focus();
      }
    }

    input.addEventListener('input', render);

    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        select(active + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        select(active - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        go(matches[active]);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSearch();
      }
    });

    close.addEventListener('click', closeSearch);
    backdrop.addEventListener('pointerdown', (event) => {
      if (event.target === backdrop) closeSearch();
    });

    document.addEventListener('keydown', (event) => {
      const tag = (event.target && event.target.tagName) || '';
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) ||
        (event.target && event.target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        if (backdrop.hidden) openSearch(document.activeElement);
        else closeSearch();
        return;
      }

      if (event.key === '/' && !typing && backdrop.hidden) {
        event.preventDefault();
        openSearch(document.activeElement);
        return;
      }

      if (event.key === 'Escape' && !backdrop.hidden) {
        event.preventDefault();
        closeSearch();
      }
    });

    function trigger() {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'site-search-trigger';
      button.setAttribute('aria-label', 'Search the site');
      button.setAttribute('aria-haspopup', 'dialog');
      button.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
        '<span class="site-search-trigger__label">Search</span>';
      button.addEventListener('click', () => openSearch(button));
      return button;
    }

    const navActions = document.querySelector('.nav__actions');
    if (navActions && !navActions.querySelector('.site-search-trigger')) {
      const before = navActions.querySelector('.theme-switch');
      navActions.insertBefore(trigger(), before || navActions.firstChild);
    }

    const subActions = document.querySelector('.legal-nav__actions, .numbers-head__actions');
    if (subActions && !subActions.querySelector('.site-search-trigger')) {
      const before = subActions.querySelector('.theme-switch, .btn, .legal-back');
      subActions.insertBefore(trigger(), before || subActions.firstChild);
    }

    const shareNav = document.querySelector('.share-nav');
    if (shareNav && !shareNav.querySelector('.site-search-trigger')) {
      const before = shareNav.querySelector('.theme-switch');
      shareNav.insertBefore(trigger(), before || shareNav.firstChild);
    }

    const sheet = document.querySelector('.nav__sheet-inner');
    if (sheet && !sheet.querySelector('.site-search-sheet')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nav__sheet-link site-search-sheet';
      button.textContent = 'Search';
      button.addEventListener('click', () => {
        const nav = document.getElementById('nav');
        const burger = document.getElementById('navBurger');
        if (nav && nav.classList.contains('is-open') && burger) burger.click();
        openSearch(button);
      });
      sheet.prepend(button);
    }
  }

  /* ---- start ------------------------------------------------------------ */

  function start() {
    setYear();
    initCookieNotice();

    if (document.body.classList.contains('app-page')) return;

    initBackTop();
    initSiteSearch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
