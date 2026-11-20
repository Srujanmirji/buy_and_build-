import type { PublicListing } from '@buybuild/contracts/types';
import { COMMERCIAL_TYPES, EMPTY_FILTERS, type SearchFilters } from './searchFilters.ts';

/**
 * What someone is looking to do: the deal switch on Discover and Search
 * (screens 2 and 3) and the chips on Home. The website has the same tabs, so
 * each maps to the same search there.
 */
export type ListingDeal = 'buy' | 'rent' | 'pg' | 'commercial';

export const LISTING_DEALS: readonly { id: ListingDeal; label: string; noun: string; nounOne: string }[] = [
  { id: 'buy', label: 'Buy', noun: 'homes for sale', nounOne: 'home for sale' },
  { id: 'rent', label: 'Rent', noun: 'homes for rent', nounOne: 'home for rent' },
  { id: 'pg', label: 'PG', noun: 'PGs', nounOne: 'PG' },
  { id: 'commercial', label: 'Commercial', noun: 'commercial spaces', nounOne: 'commercial space' },
];

/** "homes for rent", for headings and loading labels. */
export function dealNoun(deal: ListingDeal): string {
  return LISTING_DEALS.find((option) => option.id === deal)?.noun ?? 'homes';
}

/** "248 homes for rent", "1 PG". */
export function resultCount(deal: ListingDeal, total: number): string {
  const words = LISTING_DEALS.find((option) => option.id === deal);
  return `${total} ${total === 1 ? words?.nounOne : words?.noun}`;
}

/** A fresh search for a deal: Buy = sale, Rent = rent, PG = rent + PG, Commercial = sale + commercial types. */
export function dealSearch(
  deal: ListingDeal,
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

/** Which deal a search is, for marking the chip: PG and Commercial are told by their types. */
export function dealOf(purpose: PublicListing['purpose'], filters: Pick<SearchFilters, 'propertyTypes'>): ListingDeal {
  const types = filters.propertyTypes;
  if (types.length > 0 && types.every((type) => type === 'pg')) return 'pg';
  if (types.length > 0 && types.every((type) => COMMERCIAL_TYPES.includes(type))) return 'commercial';
  return purpose === 'rent' ? 'rent' : 'buy';
}
