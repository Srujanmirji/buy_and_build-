import { useSyncExternalStore } from 'react';
import type { Premium } from '@buybuild/contracts/types';
import { zPremium } from '@buybuild/contracts/schemas';
import { apiFetch } from './api-origin';

/**
 * Whether we are selling membership, and for how much.
 *
 * The price used to be typed into four separate components as "₹499/month"
 * while the business was giving membership away for three months, so the site
 * quoted a number nobody was charged and changing it meant a deploy.
 *
 * Those same four places now read this, which is why it is a shared store and
 * not a hook that fetches: four components asking the same question on one page
 * render made four identical requests. One request answers all of them.
 */
let cached: Premium | null = null;
let inFlight: Promise<void> | null = null;

const listeners = new Set<() => void>();

function announce(): void {
  for (const listener of listeners) listener();
}

export async function fetchPremium(): Promise<Premium> {
  const response = await apiFetch('/v1/premium', { credentials: 'include' });
  if (!response.ok) throw new Error('Could not load membership details.');

  const parsed = zPremium.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

function load(): void {
  inFlight ??= fetchPremium()
    .then((found) => {
      cached = found;
      announce();
    })
    .catch(() => {
      // Leaves `cached` null, which every reader treats as "show no offer".
      // Quoting a price we could not confirm is worse than quoting none, and if
      // membership has been switched off, an offer is what must not appear.
    });
}

export async function acknowledgePremiumNotice(): Promise<void> {
  await apiFetch('/v1/premium/notice/ack', { method: 'POST', credentials: 'include' });

  if (cached !== null) {
    cached = { ...cached, priceNotice: null };
    announce();
  }
}

/** Forgets what was fetched. Exists so tests start from a clean store. */
export function resetPremiumCache(): void {
  cached = null;
  inFlight = null;
  announce();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  load();

  return () => {
    listeners.delete(onChange);
  };
}

/**
 * Null while loading, and null if the request failed — in both cases nothing
 * premium-shaped renders.
 */
export function usePremium(): Premium | null {
  return useSyncExternalStore(
    subscribe,
    () => cached,
    () => null,
  );
}
