import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '../../lib/area.ts';
import { postedAgo } from '../../lib/dates.ts';
import { dealOf, type ListingDeal } from './deals.ts';
import { NO_MORE } from './filterChoices.ts';
import { filterLabels } from './filterLabels.ts';
import { cardTitle, homeName } from './listingCard.ts';
import { priceParts } from './listingDisplay.ts';
import { BUDGETS, COMMERCIAL_TYPES, type SearchFilters } from './searchFilters.ts';

type Purpose = PublicListing['purpose'];

/** Each price band as the boxes and the chips that repeat them word it. */
export const BUDGET_WORDS: Record<string, { label: string; note?: string }> = {
  'under-50l': { label: 'Under ₹50 L' },
  '50l-1cr': { label: '₹50 L to ₹1 Cr' },
  '1cr-2.5cr': { label: '₹1 Cr to ₹2.5 Cr' },
  '2.5cr-plus': { label: 'Over ₹2.5 Cr' },
  'under-10k': { label: 'Under ₹10k', note: 'a month' },
  '10k-25k': { label: '₹10k to ₹25k', note: 'a month' },
  '25k-50k': { label: '₹25k to ₹50k', note: 'a month' },
  '50k-plus': { label: 'Over ₹50k', note: 'a month' },
};

/** What narrows this search, as short words: the typed words first, then the Filters page. */
export function keptFilters(purpose: Purpose, filters: SearchFilters): string[] {
  const band = BUDGETS[purpose].find((option) => option.id === filters.budget);
  const words = band && BUDGET_WORDS[band.id];
  const labels = filterLabels(purpose, filters).map((label) =>
    words && label === band.label ? words.label : label,
  );
  const typed = filters.q.trim();
  return typed ? [`“${typed}”`, ...labels] : labels;
}

/** What a change to this search would take away, in the words of `keptFilters`. */
function goneWith(purpose: Purpose, filters: SearchFilters, patch: Partial<SearchFilters>): string {
  const after = new Set(keptFilters(purpose, { ...filters, ...patch }));
  return keptFilters(purpose, filters)
    .filter((label) => !after.has(label))
    .join(', ');
}

/** The types that stand for "any" in this deal: Commercial and PG are searches by type. */
const anyTypes = (purpose: Purpose, filters: SearchFilters) =>
  dealOf(purpose, filters) === 'commercial' ? COMMERCIAL_TYPES : [];

/** Each filter that is on, and the change that takes it off: the pills over the results. */
export function appliedFilters(
  purpose: Purpose,
  filters: SearchFilters,
): { label: string; patch: Partial<SearchFilters> }[] {
  const patches: Partial<SearchFilters>[] = [
    { budget: '' },
    { bedrooms: [] },
    { propertyTypes: anyTypes(purpose, filters) },
    { furnishing: [] },
    { isOwnerOnly: false },
    { hasPhotosOnly: false },
    { posted: [] },
    { isOwnershipChecked: false },
    { pgFor: '' },
    { hasMeals: false },
    NO_MORE,
  ];
  return patches
    .map((patch) => ({ label: goneWith(purpose, filters, patch), patch }))
    .filter(({ label }) => label !== '');
}

export interface Relaxation {
  title: string;
  /** What it takes away: "Now: 4+ BHK". */
  note: string;
  patch: Partial<SearchFilters>;
}

/** One change each that could turn no results into some, the narrowest filters first. */
export function relaxations(purpose: Purpose, filters: SearchFilters): Relaxation[] {
  const offer = (title: string, patch: Partial<SearchFilters>): Relaxation | null => {
    const gone = goneWith(purpose, filters, patch);
    return gone ? { title, note: `Now: ${gone}`, patch } : null;
  };
  return [
    offer('Any price', { budget: '' }),
    offer('Any number of bedrooms', { bedrooms: [] }),
    offer('Any type', { propertyTypes: anyTypes(purpose, filters) }),
    offer('Any furnishing', { furnishing: [] }),
    offer(filters.city.trim() ? `Look in all of ${filters.city.trim()}` : 'Look everywhere', {
      q: '',
    }),
    offer('Posted by anyone', { isOwnerOnly: false, posted: [] }),
    offer('Ownership checked or not', { isOwnershipChecked: false }),
    offer('With or without photos', { hasPhotosOnly: false }),
    offer('For anyone, with or without meals', { pgFor: '', hasMeals: false }),
    offer('Without the extra filters', NO_MORE),
  ].filter((option): option is Relaxation => option !== null);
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

const POSTER = { owner: 'Owner', agent: 'Agent', builder: 'Builder' } as const;

const joined = (separator: string, ...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(separator);

/** "Included" only when the rent covers food: a PG that lists meals may still charge for them. */
export function mealsWords(listing: PublicListing): string | null {
  if (listing.foodCharges === 'included') return 'Meals included';
  return listing.meals?.length ? 'Meals available' : null;
}

/** "Owner, 4 days ago", under a PG row. */
export function postedLine(listing: PublicListing, now: Date): string {
  return joined(
    ', ',
    listing.listedBy ? POSTER[listing.listedBy] : null,
    postedAgo(listing.publishedAt, now),
  );
}

/** A search card's words. The large card puts area and poster at the right, the small one under the place. */
export function resultWords(listing: PublicListing, size: 'large' | 'small', now: Date) {
  const { amount, per } = priceParts(listing);
  const sqft = listedAreaSqft(listing);
  const area = sqft ? formatArea(sqft) : null;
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
