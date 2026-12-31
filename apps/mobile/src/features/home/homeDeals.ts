import { LISTING_DEALS, type ListingDeal } from '../estate/deals.ts';

/**
 * The chips on Home, Discover and Search: the listing deals plus Projects, which
 * are not listings and have their own search (`/v1/projects/search`).
 */
export type HomeDeal = ListingDeal | 'projects';

const deal = (id: ListingDeal) => LISTING_DEALS.find((option) => option.id === id)?.label ?? id;

export const HOME_DEALS: readonly { id: HomeDeal; label: string }[] = [
  { id: 'buy', label: deal('buy') },
  { id: 'rent', label: deal('rent') },
  { id: 'pg', label: deal('pg') },
  { id: 'projects', label: 'Projects' },
  { id: 'commercial', label: deal('commercial') },
];
