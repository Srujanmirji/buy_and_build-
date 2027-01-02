import type { PublicListing } from '@buybuild/contracts/types';
import { COMMERCIAL_TYPES, EMPTY_FILTERS, type SearchFilters } from './searchFilters.ts';

/**
 * What someone is looking to do: the deal switch on Discover and Search
 * (screens 2 and 3) and the chips on Home. The website has the same tabs, so
 * each maps to the same search there.
 */
export type ListingDeal = 'buy' | 'rent' | 'pg' | 'commercial';

export const LISTING_DEALS: readonly { id: ListingDeal; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
  { id: 'pg', label: 'PG' },
  { id: 'commercial', label: 'Commercial' },
];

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
export function dealOf(
  purpose: PublicListing['purpose'],
  filters: Pick<SearchFilters, 'propertyTypes'>,
): ListingDeal {
  const types = filters.propertyTypes;
  if (types.length > 0 && types.every((type) => type === 'pg')) return 'pg';
  if (types.length > 0 && types.every((type) => COMMERCIAL_TYPES.includes(type)))
    return 'commercial';
  return purpose === 'rent' ? 'rent' : 'buy';
}

/** The deal the typed words plainly ask for: none when they say neither, or both. */
export function dealInWords(words: string): PublicListing['purpose'] | null {
  const isRent = /\brent(als?)?\b/i.test(words);
  const isSale = /\b((for|or) sale|buy)\b/i.test(words);
  return isRent === isSale ? null : isRent ? 'rent' : 'sale';
}

/** The search for words typed with `deal` picked: words that name the other deal win over the pick. */
export function searchForWords(
  deal: ListingDeal,
  city: string,
  words: string,
): ReturnType<typeof dealSearch> {
  const picked = dealSearch(deal, city, words);
  const said = dealInWords(words);
  if (!said || said === picked.purpose) return picked;
  // Commercial is bought or rented; PG is only rented, so buying leaves it.
  if (deal === 'commercial') return { ...picked, purpose: said };
  return dealSearch(said === 'rent' ? 'rent' : 'buy', city, words);
}
