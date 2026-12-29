/*
 * The visitor's light or dark choice, applied before the page is first painted.
 * Loaded by root.tsx as a blocking script ahead of the stylesheets, so it must
 * stay small and must never throw.
 */
/* global window, document, Event */
(function () {
  var DEFAULT_CHOICE = 'light'; // until the owner decides otherwise
  var KEY = 'theme';
  var DARK_GROUND = '#0B1B26';
  var root = document.documentElement;
  var media = null;
  var darkMeta = null;

  function isChoice(value) {
    return value === 'light' || value === 'dark' || value === 'system';
  }

  function saved() {
    try {
      var value = window.localStorage.getItem(KEY);
      return isChoice(value) ? value : DEFAULT_CHOICE;
    } catch {
      return DEFAULT_CHOICE;
    }
  }

  function apply(choice) {
    var isDark = choice === 'dark' || (choice === 'system' && media !== null && media.matches);
    root.setAttribute('data-theme', choice);
    root.classList.toggle('dark', isDark);
    // The page's own theme-color tag belongs to React, which would add a second
    // copy if it were edited. The first tag wins, so dark puts one ahead of it.
    if (isDark && !darkMeta) {
      darkMeta = document.createElement('meta');
      darkMeta.name = 'theme-color';
      darkMeta.content = DARK_GROUND;
      document.head.insertBefore(darkMeta, document.head.querySelector('meta[name="theme-color"]'));
    } else if (!isDark && darkMeta) {
      darkMeta.remove();
      darkMeta = null;
    }
    window.dispatchEvent(new Event('bnb:theme-changed'));
  }

  try {
    media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', function () {
      apply(root.getAttribute('data-theme'));
    });
  } catch {
    // No way to hear the device: system reads it once, or stays light.
  }

  window.addEventListener('bnb:theme-choose', function (event) {
    if (!isChoice(event.detail)) return;
    try {
      window.localStorage.setItem(KEY, event.detail);
    } catch {
      // Storage is blocked: the choice lasts for this page.
    }
    apply(event.detail);
  });

  // Another tab changed it. A null key means storage was cleared.
  window.addEventListener('storage', function (event) {
    if (event.key === KEY || event.key === null) apply(saved());
  });

  apply(saved());
})();
