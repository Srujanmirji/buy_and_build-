import { useSyncExternalStore } from 'react';

type SavingNavigator = Navigator & {
  connection?: { saveData?: boolean; effectiveType?: string };
};

const subscribe = () => () => {};

function read(): 'intent' | 'none' {
  const { connection } = navigator as SavingNavigator;
  return connection?.saveData || connection?.effectiveType?.endsWith('2g') ? 'none' : 'intent';
}

/**
 * The `prefetch` value for a main navigation link or a listing card: fetch
 * ahead on hover, focus or touch, unless the visitor saves data or is on 2G.
 * The server and the first browser render say 'none', so hydration matches.
 *
 * For pages without a loader, where this fetches code alone, and for the
 * listing page, whose loader only reads. Intent only, never viewport: a list
 * would ask for every listing on it.
 */
export function useLinkPrefetch(): 'intent' | 'none' {
  return useSyncExternalStore(subscribe, read, () => 'none' as const);
}
