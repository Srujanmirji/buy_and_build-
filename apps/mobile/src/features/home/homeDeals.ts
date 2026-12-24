import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import { LISTING_DEALS, type ListingDeal } from '../estate/deals.ts';

/**
 * Home's quick links: the listing deals plus Projects, which are not listings
 * and have their own search (`/v1/projects/search`). PG is on Discover, as drawn.
 */
export type HomeDeal = Exclude<ListingDeal, 'pg'> | 'projects';

const deal = (id: ListingDeal) => LISTING_DEALS.find((option) => option.id === id)?.label ?? id;

export const HOME_DEALS: readonly { id: HomeDeal; label: string }[] = [
  { id: 'buy', label: deal('buy') },
  { id: 'rent', label: deal('rent') },
  { id: 'projects', label: 'Projects' },
  { id: 'commercial', label: deal('commercial') },
];

/**
 * The city a screen is about: the one in the URL if the API still lists it,
 * else the busiest city (the API sends them busiest first). Null when no city
 * has enough live listings to have a page yet; the screen then covers them all.
 */
export function chooseCity(places: readonly PlaceSummaryLink[], slug: string | undefined): PlaceSummaryLink | null {
  return places.find((place) => place.slug === slug) ?? places[0] ?? null;
}
