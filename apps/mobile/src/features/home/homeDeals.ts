import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import { LISTING_DEALS, type ListingDeal } from '../estate/deals.ts';

/**
 * The deal chips on Home (screen 1): the listing deals plus Projects, which
 * are not listings and have their own search (`/v1/projects/search`).
 */
export type HomeDeal = ListingDeal | 'projects';

export const HOME_DEALS: readonly { id: HomeDeal; label: string }[] = [
  ...LISTING_DEALS.filter((deal) => deal.id !== 'commercial'),
  { id: 'projects', label: 'Projects' },
  ...LISTING_DEALS.filter((deal) => deal.id === 'commercial'),
];

/** A deal from the URL. Anything unknown is Buy, the design's default. */
export function parseDeal(value: unknown): HomeDeal {
  return HOME_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';
}

/**
 * The city a screen is about: the one in the URL if the API still lists it,
 * else the busiest city (the API sends them busiest first). Null when no city
 * has enough live listings to have a page yet; the screen then covers them all.
 */
export function chooseCity(places: readonly PlaceSummaryLink[], slug: string | undefined): PlaceSummaryLink | null {
  return places.find((place) => place.slug === slug) ?? places[0] ?? null;
}
