import { useEffect, useRef, useState } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';
import type { ListingSearchResult } from '@buybuild/contracts/types';
import { searchListings, type ListingFilters } from '../../shared/api/listings-search.api';

export interface ListingSearchLoaderData {
  /** The query these results answer, so the browser knows not to repeat it. */
  queryKey: string;
  results: ListingSearchResult;
}

/**
 * Same route, new filters: the browser runs the search itself (below), so the
 * server loader is not asked to run it a second time.
 */
export function shouldRevalidateOnPathOnly({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname;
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

    let isCurrent = true;
    setIsLoading(true);

    searchListings(JSON.parse(queryKey) as ListingFilters)
      .then((found) => {
        if (!isCurrent) return;
        setResults(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load listings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [queryKey, attempt]);

  return { results, isLoading, loadError, retry: () => setAttempt((count) => count + 1) };
}
