import { useEffect, useSyncExternalStore } from 'react';
import { zOrdering } from '@buybuild/contracts/schemas';
import { apiFetch } from './api-origin';

/**
 * Whether buyers can order materials, as the head admin last set it.
 *
 * A shared store, like the Premium price: the header, the page and the footer
 * ask the same question on one render, and one request answers all of them.
 */
let cached: boolean | null = null;
/** How often the setting was really told to us, by the server or the admin's switch. */
let answers = 0;
let inFlight: Promise<void> | null = null;

const listeners = new Set<() => void>();

function announce(): void {
  for (const listener of listeners) listener();
}

async function fetchIsOpen(): Promise<boolean> {
  const response = await apiFetch('/v1/materials/ordering');
  if (!response.ok) throw new Error('Could not load the ordering setting.');
  return zOrdering.parse(await response.json()).isOpen;
}

function load(): void {
  const asked = answers;
  inFlight ??= fetchIsOpen()
    .then((isOpen) => {
      inFlight = null;
      // The admin turned the switch while this was on its way: theirs is newer.
      if (answers === asked) setOrderingOpen(isOpen);
    })
    .catch(() => {
      // Closed when we cannot tell: the server would refuse the order anyway.
      // Asked again by the next page, so one failed request does not hide the
      // cart until a reload.
      inFlight = null;
      cached ??= false;
      announce();
    });
}

/** For the Try again of a page that could not read the setting. */
export { load as askOrderingAgain };

/** Also called by the admin's switch, so the console follows it without a reload. */
export function setOrderingOpen(isOpen: boolean): void {
  cached = isOpen;
  answers += 1;
  announce();
}

/** Forgets what was fetched. Exists so tests start from a clean store. */
export function resetOrderingCache(): void {
  cached = null;
  answers = 0;
  inFlight = null;
  announce();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  if (answers === 0) load();

  return () => {
    listeners.delete(onChange);
  };
}

/**
 * Asks again when a page opens, and each time its tab is shown: for a page
 * that must not go on refusing, or offering, a payment on an old answer.
 */
export function useLatestOrderingSetting(): void {
  useEffect(() => {
    const ask = () => {
      if (document.visibilityState === 'visible') load();
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
  }, []);
}

/** True only when we were told it is closed: a failed read counts as closed, but proves nothing. */
export function useIsToldOrderingClosed(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => answers > 0 && cached === false,
    () => false,
  );
}

/** Null until the server has answered. */
export function useOrderingSetting(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => cached,
    () => null,
  );
}
