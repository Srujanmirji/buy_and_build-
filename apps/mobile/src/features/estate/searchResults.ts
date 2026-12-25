import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, listedAreaSqft } from '@buybuild/utils/formatters';
import { postedAgo } from '../../lib/dates.ts';
import type { ListingDeal } from './deals.ts';
import { filterLabels } from './filterLabels.ts';
import { cardTitle, homeName } from './listingCard.ts';
import { priceParts } from './listingDisplay.ts';
import { BUDGETS, type SearchFilters } from './searchFilters.ts';

type Purpose = PublicListing['purpose'];

/** Each price band in page 2's two lines, for the bars and for the chips that repeat them. */
export const BUDGET_WORDS: Record<string, { top: string; label: string }> = {
  'under-50l': { top: 'Under', label: '₹50 L' },
  '50l-1cr': { top: '₹50 L to', label: '₹1 Cr' },
  '1cr-2.5cr': { top: '₹1 Cr to', label: '₹2.5 Cr' },
  '2.5cr-plus': { top: 'Over', label: '₹2.5 Cr' },
  'under-10k': { top: 'Under', label: '₹10k' },
  '10k-25k': { top: '₹10k to', label: '₹25k' },
  '25k-50k': { top: '₹25k to', label: '₹50k' },
  '50k-plus': { top: 'Over', label: '₹50k' },
};

/** What narrows this search, as short words: the typed words first, then the Filters page. */
export function keptFilters(purpose: Purpose, filters: SearchFilters): string[] {
  const band = BUDGETS[purpose].find((option) => option.id === filters.budget);
  const words = band && BUDGET_WORDS[band.id];
  const labels = filterLabels(purpose, filters).map((label) =>
    words && label === band.label ? `${words.top} ${words.label}` : label,
  );
  const typed = filters.q.trim();
  return typed ? [`“${typed}”`, ...labels] : labels;
}

/**
 * What a search finds. Buy and Rent hold shops, plots and PGs as well as homes,
 * so neither is called homes; `one` and `many` go after a number.
 */
const FOUND: Record<ListingDeal, { noun: string; one: string; many: string }> = {
  buy: { noun: 'properties for sale', one: 'for sale', many: 'for sale' },
  rent: { noun: 'properties for rent', one: 'for rent', many: 'for rent' },
  pg: { noun: 'PGs', one: 'PG', many: 'PGs' },
  commercial: { noun: 'commercial spaces', one: 'commercial space', many: 'commercial spaces' },
};

/** "properties for sale", for titles, loading labels and errors. */
export const foundNoun = (deal: ListingDeal): string => FOUND[deal].noun;

/** "16 for sale", "3 PGs": short enough for one line beside the order and Save search. */
export function countWords(deal: ListingDeal, total: number): string {
  return `${total} ${total === 1 ? FOUND[deal].one : FOUND[deal].many}`;
}

/**
 * Card heights as each board draws them. Only Buy draws a second large card;
 * the others repeat the first. Rent's tall card stretches to the two beside it.
 */
export const RESULT_HEIGHTS: Record<ListingDeal, { first: number; later: number; small: number; stacked: number }> = {
  buy: { first: 336, later: 280, small: 252, stacked: 224 },
  rent: { first: 312, later: 312, small: 252, stacked: 224 },
  pg: { first: 308, later: 308, small: 252, stacked: 224 },
  commercial: { first: 404, later: 404, small: 232, stacked: 224 },
};

export type ResultKind = 'large' | 'pair' | 'stack' | 'row';

/**
 * Results in the shapes each board draws: a large card, then two side by side
 * (Buy, Commercial) or one tall beside two (Rent), and so on. PGs are one large
 * card and then rows. A short last group falls back to a shape it can fill.
 */
export function resultRows<T>(deal: ListingDeal, items: readonly T[]): { kind: ResultKind; items: T[] }[] {
  const rows: { kind: ResultKind; items: T[] }[] = [];
  for (let at = 0; at < items.length; ) {
    const isLead = deal === 'pg' || rows.length % 2 === 0;
    const group = items.slice(at, at + (isLead ? 1 : deal === 'rent' ? 3 : 2));
    const grouped = group.length === 3 ? 'stack' : group.length === 2 ? 'pair' : 'large';
    rows.push({ kind: deal === 'pg' && at > 0 ? 'row' : grouped, items: group });
    at += group.length;
  }
  return rows;
}

const POSTER = { owner: 'Owner', agent: 'Agent', builder: 'Builder' } as const;

const joined = (separator: string, ...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(separator);

/** "Included" only when the rent covers food: a PG that lists meals may still charge for them. */
export function mealsWords(listing: PublicListing): string | null {
  if (listing.foodCharges === 'included') return 'Meals included';
  return listing.meals?.length ? 'Meals available' : null;
}

/** "Owner, 4 days ago", under a PG row. */
export function postedLine(listing: PublicListing, now: Date): string {
  return joined(', ', listing.listedBy ? POSTER[listing.listedBy] : null, postedAgo(listing.publishedAt, now));
}

/** "Keshwapur, 2,850 sq ft", under the newest card in Recently viewed. */
export function leadPlace(listing: PublicListing): string {
  const sqft = listedAreaSqft(listing) ?? listing.plotAreaSqft;
  const area = sqft ? formatArea(sqft).replace('sq.ft', 'sq ft') : null;
  return joined(', ', listing.localityPublic.trim() || listing.city.trim(), area);
}

/** A search card's words. The large card puts area and poster at the right, the small one under the place. */
export function resultWords(listing: PublicListing, size: 'large' | 'small', now: Date) {
  const { amount, per } = priceParts(listing);
  const sqft = listedAreaSqft(listing);
  const area = sqft ? formatArea(sqft).replace('sq.ft', 'sq ft') : null;
  const poster = listing.listedBy ? POSTER[listing.listedBy] : null;
  const isPg = listing.propertyType === 'pg';
  const fact = size === 'large' && isPg ? (mealsWords(listing) ?? area) : area;
  return {
    price: amount,
    priceUnit: per ?? undefined,
    title: size === 'large' ? cardTitle(listing) : homeName(listing),
    place: size === 'large' ? undefined : listing.localityPublic.trim() || listing.city.trim(),
    meta: joined('\n', fact, poster) || undefined,
    posted: postedLine(listing, now),
  };
}
