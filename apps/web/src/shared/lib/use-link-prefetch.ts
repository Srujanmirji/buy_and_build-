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
 * The `prefetch` value for a main navigation link: fetch ahead on hover, focus
 * or touch, unless the visitor saves data or is on 2G. The server and the first
 * browser render say 'none', so hydration matches.
 *
 * Only for pages without a loader, where this fetches code alone. A page's data
 * answers `max-age=0`, so fetching it early would likely fetch it twice.
 */
export function useLinkPrefetch(): 'intent' | 'none' {
  return useSyncExternalStore(subscribe, read, () => 'none' as const);
}
