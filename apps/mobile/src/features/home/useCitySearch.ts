import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePlaces } from '@/features/estate/useListings';
import { citySearchStatus, popularCities, suggestQuery, suggestedCities } from './city';
import { suggestPlaces } from './cities.client';

/** Long enough that a word being typed is one request, not one a letter. */
const DEBOUNCE_MS = 300;
/** District and pincode names do not change from one minute to the next. */
const SUGGESTIONS_STALE_MS = 60 * 60 * 1000;

export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/**
 * The City screen: the popular cities, and a search of all India. Each query is
 * kept under its own words, so a late answer to older words is never shown.
 */
export function useCitySearch() {
  const [query, setQuery] = useState('');
  const asked = useDebounced(suggestQuery(query), DEBOUNCE_MS);
  const places = usePlaces();
  const suggestions = useQuery({
    queryKey: ['city-suggestions', asked],
    queryFn: ({ signal }) => suggestPlaces(asked ?? '', signal),
    enabled: asked !== null,
    staleTime: SUGGESTIONS_STALE_MS,
  });
  const results = suggestedCities(suggestions.data ?? [], places.data);
  const status = citySearchStatus({
    typed: query,
    asked,
    found: suggestions.data ? results.length : undefined,
    error: suggestions.error,
  });

  return {
    query,
    setQuery,
    status,
    /** Only for `status === 'results'`. */
    results: status === 'results' ? results : [],
    retry: () => void suggestions.refetch(),
    popular: popularCities(places.data),
    isLoadingPopular: places.isPending,
    hasPopularFailed: places.isError && places.data === undefined,
    retryPopular: () => void places.refetch(),
  };
}
