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

/** The two cities the design draws. Dharwad first, as on the website. */
const LAUNCH_CITIES: readonly PlaceSummaryLink[] = [
  { name: 'Dharwad', slug: 'dharwad', total: 0 },
  { name: 'Hubballi', slug: 'hubballi', total: 0 },
];

/**
 * The API lists a city only once it has enough homes for a page of its own, so
 * a young market, a slow reply or no connection would leave no city to choose.
 */
export function citiesToOffer(places: readonly PlaceSummaryLink[] | undefined): readonly PlaceSummaryLink[] {
  const listed = places ?? [];
  return [...listed, ...LAUNCH_CITIES.filter((city) => !listed.some((place) => place.slug === city.slug))];
}

/**
 * The city a screen is about: the one in the URL if the API still lists it,
 * else the busiest city (the API sends them busiest first).
 */
export function chooseCity(places: readonly PlaceSummaryLink[], slug: string | undefined): PlaceSummaryLink | null {
  return places.find((place) => place.slug === slug) ?? places[0] ?? null;
}
