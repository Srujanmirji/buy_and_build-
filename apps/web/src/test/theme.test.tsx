import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { createRoutesStub } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from '../root';
import { AppearanceControl } from '../shared/components/AppearanceControl';
import { clearSession } from '../shared/stores/session.store';

const SCRIPT = readFileSync(join(__dirname, '../../public/theme.js'), 'utf8');
const root = document.documentElement;

const observers: MutationObserver[] = [];
class TrackedObserver extends MutationObserver {
  constructor(callback: MutationCallback) {
    super(callback);
    observers.push(this);
  }
}
const run = (page: EventTarget) =>
  new Function('window', 'MutationObserver', SCRIPT)(page, TrackedObserver);
afterEach(() => observers.splice(0).forEach((observer) => observer.disconnect()));

interface Device {
  isDark?: boolean;
  stored?: string;
  isStorageBlocked?: boolean;
  hasMatchMedia?: boolean;
}

/** Runs the script against its own window, so nothing outlives the test. */
function load({
  isDark = false,
  stored,
  isStorageBlocked = false,
  hasMatchMedia = true,
}: Device = {}) {
  const store = new Map(stored === undefined ? [] : [['theme', stored]]);
  const media = Object.assign(new EventTarget(), { matches: isDark });
  const page = new EventTarget();
  Object.defineProperty(page, 'localStorage', {
    get() {
      if (isStorageBlocked) throw new Error('SecurityError');
      return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      };
    },
  });
  if (hasMatchMedia) Object.assign(page, { matchMedia: () => media });
  run(page);
  return {
    store,
    page,
    choose: (choice: string) =>
      page.dispatchEvent(new CustomEvent('bnb:theme-choose', { detail: choice })),
    setDeviceDark(next: boolean) {
      media.matches = next;
      media.dispatchEvent(new Event('change'));
    },
    otherTab(key: string | null, value?: string) {
      if (value === undefined) store.delete('theme');
      else store.set('theme', value);
      page.dispatchEvent(Object.assign(new Event('storage'), { key }));
    },
  };
}

const themeColours = () =>
  [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) =>
    meta.getAttribute('content'),
  );
const isDark = () => root.classList.contains('dark');

beforeEach(() => {
  root.className = '';
  delete root.dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" content="#FF6E42">';
});

describe('theme.js', () => {
  it.each([
    [undefined, true, false, 'light'],
    ['light', true, false, 'light'],
    ['dark', false, true, 'dark'],
    ['system', true, true, 'system'],
    ['system', false, false, 'system'],
    ['purple', true, false, 'light'],
  ])('saved %s on a device with dark=%s', (stored, deviceDark, expected, choice) => {
    load({ stored, isDark: deviceDark });
    expect(isDark()).toBe(expected);
    expect(root.dataset.theme).toBe(choice);
    // The first tag wins; React's own is never edited.
    expect(themeColours()).toEqual(expected ? ['#0B1B26', '#FF6E42'] : ['#FF6E42']);
  });

  it('stays light, and still takes a choice, when storage throws', () => {
    const { choose } = load({ isStorageBlocked: true, isDark: true });
    expect(isDark()).toBe(false);
    choose('dark');
    expect(isDark()).toBe(true);
  });

  it('works without matchMedia', () => {
    const { choose } = load({ hasMatchMedia: false, stored: 'system' });
    expect(isDark()).toBe(false);
    choose('dark');
    expect(isDark()).toBe(true);
  });

  it('saves a choice and ignores one it does not know', () => {
    const { store, choose } = load();
    choose('dark');
    choose('purple');
    expect(store.get('theme')).toBe('dark');
    choose('light');
    expect(isDark()).toBe(false);
    expect(themeColours()).toEqual(['#FF6E42']);
  });

  it('follows a change made in another tab, including cleared storage', () => {
    const { otherTab } = load();
    otherTab('theme', 'dark');
    expect(isDark()).toBe(true);
    otherTab('something-else', 'light');
    expect(isDark()).toBe(true);
    otherTab(null);
    expect(isDark()).toBe(false);
  });

  it('follows the device only while the choice is system', () => {
    const { choose, setDeviceDark } = load({ stored: 'system' });
    setDeviceDark(true);
    expect(isDark()).toBe(true);
    expect(themeColours()).toHaveLength(2);
    choose('light');
    setDeviceDark(false);
    setDeviceDark(true);
    expect(isDark()).toBe(false);
  });

  it('leaves the server’s page hydrating without a warning', async () => {
    const page = (
      <html lang="en" suppressHydrationWarning>
        <head>
          <meta name="theme-color" content="#FF6E42" />
          <script src="/theme.js" />
        </head>
        <body />
      </html>
    );
    const sent = new DOMParser().parseFromString(renderToString(page), 'text/html');
    // `screen` holds on to this body, so it goes back afterwards.
    const before = [...root.childNodes];
    root.innerHTML = sent.documentElement.innerHTML;
    load({ stored: 'dark' });
    const errors = vi.spyOn(console, 'error');
    const recovered = vi.fn();
    const app = await act(async () =>
      hydrateRoot(document, page, { onRecoverableError: recovered }),
    );
    expect(recovered).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(themeColours()).toEqual(['#0B1B26', '#FF6E42']);
    expect(isDark()).toBe(true);
    errors.mockRestore();
    act(() => app.unmount());
    root.replaceChildren(...before);
  });

  it('comes back when React rebuilds a document that did not match', async () => {
    const page = (words: string) => (
      <html lang="en" suppressHydrationWarning>
        <head>
          <meta name="theme-color" content="#FF6E42" />
        </head>
        <body>{words}</body>
      </html>
    );
    const sent = new DOMParser().parseFromString(renderToString(page('sent')), 'text/html');
    const before = [...root.childNodes];
    root.innerHTML = sent.documentElement.innerHTML;
    const { choose, setDeviceDark } = load({ isStorageBlocked: true });
    choose('system');
    setDeviceDark(true);
    const recovered = vi.fn();
    const app = await act(async () =>
      hydrateRoot(document, page('drawn'), { onRecoverableError: recovered }),
    );
    expect(recovered).toHaveBeenCalled();
    expect(root.dataset.theme).toBe('system');
    expect(isDark()).toBe(true);
    expect(themeColours()).toEqual(['#0B1B26', '#FF6E42']);
    act(() => app.unmount());
    root.replaceChildren(...before);
  });

  it('blocks the first paint of every page, ahead of the stylesheets', () => {
    const Page = createRoutesStub([{ path: '/', Component: () => <Layout>page</Layout> }]);
    const { head } = new DOMParser().parseFromString(renderToString(<Page />), 'text/html');
    const script = head.querySelector('script[src="/theme.js"]');
    expect(script).not.toBeNull();
    expect(script?.matches('[async], [defer], [type="module"]')).toBe(false);
    const source = readFileSync(join(__dirname, '../root.tsx'), 'utf8');
    expect(source.indexOf('src="/theme.js"')).toBeLessThan(source.indexOf('<Links'));
    expect(source).toContain('<html lang="en" suppressHydrationWarning>');
  });

  it('is kept when a person signs out, as the chosen city is', () => {
    localStorage.setItem('theme', 'dark');
    clearSession();
    expect(localStorage.getItem('theme')).toBe('dark');
    localStorage.clear();
  });
});

describe('AppearanceControl', () => {
  let stop = () => {};

  // Wires the script to the real window, where the control talks to it.
  beforeEach(() => {
    const added: [string, EventListenerOrEventListenerObject][] = [];
    const add = window.addEventListener.bind(window);
    const spy = vi.spyOn(window, 'addEventListener').mockImplementation((type, listener) => {
      added.push([type, listener]);
      add(type, listener);
    });
    run(window);
    spy.mockRestore();
    stop = () => added.forEach(([type, listener]) => window.removeEventListener(type, listener));
  });

  afterEach(() => {
    stop();
    localStorage.clear();
  });

  it('shows three named choices and keeps two copies of itself in step', async () => {
    render(
      <>
        <AppearanceControl />
        <AppearanceControl />
      </>,
    );
    expect(screen.getAllByRole('group', { name: 'Appearance' })).toHaveLength(2);
    const [first, second] = screen.getAllByRole('radio', { name: 'Light' });
    expect(first).toBeChecked();
    expect(second).toBeChecked();

    await userEvent.click(screen.getAllByRole('radio', { name: 'Dark' })[1] as HTMLElement);
    screen.getAllByRole('radio', { name: 'Dark' }).forEach((radio) => expect(radio).toBeChecked());
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(isDark()).toBe(true);

    act(() => {
      localStorage.setItem('theme', 'system');
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
    });
    screen
      .getAllByRole('radio', { name: 'System' })
      .forEach((radio) => expect(radio).toBeChecked());
  });
});
