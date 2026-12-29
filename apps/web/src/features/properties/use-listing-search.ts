import { useEffect, useRef, useState } from 'react';
import type { ListingSearchResult } from '@buybuild/contracts/types';
import { searchListings, type ListingFilters } from '../../shared/api/listings-search.api';

export interface ListingSearchLoaderData {
  /** The query these results answer, so the browser knows not to repeat it. */
  queryKey: string;
  results: ListingSearchResult;
}

/**
 * Listings for a query, in all four states.
 *
 * The server already ran the first search, so the first render does not
 * repeat it. After that every change to the query runs it again in the
 * browser, and a slow earlier answer can never overwrite a later one.
 */
export function useListingSearch(query: ListingFilters, loaderData?: ListingSearchLoaderData) {
  const queryKey = JSON.stringify(query);
  const servedQueryKey = useRef(loaderData?.queryKey);

  const [results, setResults] = useState<ListingSearchResult>(
    loaderData?.results ?? { items: [], total: 0 },
  );
  const [isLoading, setIsLoading] = useState(!loaderData);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (servedQueryKey.current === queryKey) {
      servedQueryKey.current = undefined;
      return;
    }
    servedQueryKey.current = undefined;

    // A newer search cancels this one.
    const controller = new AbortController();
    const { signal } = controller;
    setIsLoading(true);

    searchListings(JSON.parse(queryKey) as ListingFilters, undefined, signal)
      .then((found) => {
        if (signal.aborted) return;
        setResults(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load listings.');
      })
      .finally(() => {
        if (!signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [queryKey, attempt]);

  return { results, isLoading, loadError, retry: () => setAttempt((count) => count + 1) };
}
