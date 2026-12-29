import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { citySearchStatus, suggestQuery } from '@/features/home/city';
import { suggestPlaces } from '@/features/home/cities.client';
import { useDebounced } from '@/features/home/useCitySearch';
import { placeRows } from './places';

/** The City screen's search, kept as places with their pincodes. It shares that screen's cache. */
export function usePlaceSearch() {
  const [query, setQuery] = useState('');
  const asked = useDebounced(suggestQuery(query), 300);
  const found = useQuery({
    queryKey: ['city-suggestions', asked],
    queryFn: ({ signal }) => suggestPlaces(asked ?? '', signal),
    enabled: asked !== null,
    // District and pincode names do not change from one minute to the next.
    staleTime: 60 * 60 * 1000,
  });
  const rows = placeRows(found.data ?? []);
  const status = citySearchStatus({
    typed: query,
    asked,
    found: found.data ? rows.length : undefined,
    error: found.error,
  });

  return {
    query,
    setQuery,
    status,
    rows: status === 'results' ? rows : [],
    retry: () => void found.refetch(),
  };
}
