import { router } from 'expo-router';
import type { ListingPurpose } from './estate.client';
import type { SearchFilters } from './searchFilters';
import { toRouteParams } from './searchRoute';

/** Open the Search tab on this search, its filters in the route (Home, Discover). */
export function openSearch(purpose: ListingPurpose, filters: SearchFilters): void {
  const params = Object.fromEntries(
    Object.entries(toRouteParams(purpose, filters)).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
  router.push({ pathname: '/properties', params });
}
