import type { PlaceSummaryLink, PublicListing } from '@buybuild/contracts/types';
import { EMPTY_FILTERS, type SearchFilters } from '../estate/searchFilters.ts';

/** The deal chips on Home (screen 1): what the person is looking to do. */
export type HomeDeal = 'buy' | 'rent' | 'pg' | 'projects' | 'commercial';

export const HOME_DEALS: readonly { id: HomeDeal; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
  { id: 'pg', label: 'PG' },
  { id: 'projects', label: 'Projects' },
  { id: 'commercial', label: 'Commercial' },
];

/** The same commercial types the website's "Commercial Spaces" search uses. */
const COMMERCIAL_TYPES: PublicListing['propertyType'][] = [
  'commercial_office',
  'commercial_shop',
  'warehouse',
  'industrial',
  'other_commercial',
];

/** A deal from the URL. Anything unknown is Buy, the design's default. */
export function parseDeal(value: unknown): HomeDeal {
  return HOME_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';
}

/**
 * The listing search a deal stands for. Projects are not listings; they have
 * their own search (`/v1/projects/search`), so they are not handled here.
 */
export function dealSearch(
  deal: Exclude<HomeDeal, 'projects'>,
  city: string,
  q = '',
): { purpose: PublicListing['purpose']; filters: SearchFilters } {
  const base: SearchFilters = { ...EMPTY_FILTERS, city, q };
  switch (deal) {
    case 'buy':
      return { purpose: 'sale', filters: base };
    case 'rent':
      return { purpose: 'rent', filters: base };
    case 'pg':
      return { purpose: 'rent', filters: { ...base, propertyTypes: ['pg'] } };
    case 'commercial':
      return { purpose: 'sale', filters: { ...base, propertyTypes: COMMERCIAL_TYPES } };
  }
}

/**
 * The city Home is about: the one in the URL if the API still lists it, else
 * the busiest city (the API sends them busiest first). Null when no city has
 * enough live listings to have a page yet; Home then covers every city.
 */
export function chooseCity(places: readonly PlaceSummaryLink[], slug: string | undefined): PlaceSummaryLink | null {
  return places.find((place) => place.slug === slug) ?? places[0] ?? null;
}
