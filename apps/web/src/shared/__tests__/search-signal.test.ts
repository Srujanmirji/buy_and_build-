import { afterEach, expect, test, vi } from 'vitest';
import { suggestPlaces } from '../api/geo.api';
import { searchListings } from '../api/listings-search.api';
import { fetchCatalogueFacets, fetchCataloguePage } from '../api/orders.api';
import { searchProjects } from '../api/projects.api';

afterEach(() => vi.unstubAllGlobals());

const SEARCHES: [string, (signal: AbortSignal) => Promise<unknown>][] = [
  ['places', (signal) => suggestPlaces('hub', signal)],
  ['listings', (signal) => searchListings({}, undefined, signal)],
  ['projects', (signal) => searchProjects({}, undefined, signal)],
  ['catalogue', (signal) => fetchCataloguePage({}, undefined, signal)],
  ['catalogue filters', (signal) => fetchCatalogueFacets({}, { signal })],
];

test.each(SEARCHES)(
  'a cancelled search for %s stops its request',
  async (_name, search) => {
    // Answers only by giving up, as `fetch` does when its signal aborts.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('stopped')));
          }),
      ),
    );
    const controller = new AbortController();

    const pending = search(controller.signal);
    controller.abort();

    await expect(pending).rejects.toThrow();
  },
  2000,
);
