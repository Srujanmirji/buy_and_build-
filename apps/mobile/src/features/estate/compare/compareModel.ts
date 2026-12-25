import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { humanise, ratePerSqft } from '@buybuild/utils/listing-facts';
import { pageKind } from '../detail/detailModel.ts';
import { POSSESSION, POSTER } from '../listingCard.ts';
import { furnishingLabel, listingSpecs } from '../listingDisplay.ts';

/** Up to three properties side by side: which are picked, and what is set beside what. */

export const MAX_COMPARE = 3;
/** A listing code, and nothing that could bend the address it is put into. */
const CODE = /^[\w-]{1,40}$/;

export const withPick = (picks: readonly string[], code: string): string[] =>
  picks.includes(code) || picks.length >= MAX_COMPARE ? [...picks] : [...picks, code];

export const togglePick = (picks: readonly string[], code: string): string[] =>
  picks.includes(code) ? picks.filter((pick) => pick !== code) : withPick(picks, code);

/** What the phone held, as codes. Anything else counts as nothing picked. */
export function parsePicks(held: string | null): string[] {
  try {
    const value: unknown = JSON.parse(held ?? '[]');
    if (!Array.isArray(value)) return [];
    const codes = value.filter(
      (code): code is string => typeof code === 'string' && CODE.test(code),
    );
    return [...new Set(codes)].slice(0, MAX_COMPARE);
  } catch {
    return [];
  }
}

/** The one value that beats every other; nothing stands out alone or in a tie. */
function only(
  values: readonly (number | null)[],
  pick: (...numbers: number[]) => number,
): number | null {
  const given = values.filter((value) => value !== null);
  const best = given.length > 1 ? pick(...given) : null;
  return best !== null && given.filter((value) => value === best).length === 1 ? best : null;
}

/** Price per sq ft, for sales that give an area; empty when none does. `share` is of the dearest. */
export function priceBars(listings: readonly PublicListing[]) {
  const rates = listings.map(ratePerSqft);
  const top = Math.max(0, ...rates.map((rate) => rate ?? 0));
  if (top === 0) return [];
  const lowest = only(rates, Math.min);
  return listings.map((listing, index) => {
    const rate = rates[index] ?? null;
    return {
      code: listing.listingCode,
      amount: rate === null ? null : formatINR(rate * 100),
      share: rate === null ? 0 : rate / top,
      isLowest: rate !== null && rate === lowest,
    };
  });
}

/** Each one's area: the built area, or a plot's land. Empty when none gives one. */
export function sizeBlocks(listings: readonly PublicListing[]) {
  const areas = listings.map((listing) => listedAreaSqft(listing) ?? listing.plotAreaSqft ?? null);
  const top = Math.max(0, ...areas.map((area) => area ?? 0));
  if (top === 0) return [];
  const largest = only(areas, Math.max);
  return listings.map((listing, index) => {
    const area = areas[index] ?? null;
    return {
      code: listing.listingCode,
      amount: area === null ? null : formatArea(area).replace(' sq.ft', ''),
      share: area === null ? 0 : area / top,
      isLargest: area !== null && area === largest,
    };
  });
}

type Fact = (listing: PublicListing) => string | null | undefined;

const FACTS: readonly [string, Fact][] = [
  [
    'Bedrooms',
    ({ bedrooms }) => (bedrooms == null ? null : bedrooms === 0 ? '1 RK' : String(bedrooms)),
  ],
  ['Bathrooms', ({ bathrooms }) => (bathrooms ? String(bathrooms) : null)],
  ['Facing', ({ facing }) => (facing ? humanise(facing) : null)],
  ['Parking', (listing) => listingSpecs(listing).find((spec) => spec.label === 'Parking')?.value],
  ['Furnishing', furnishingLabel],
  ['Possession', ({ possessionStatus }) => possessionStatus && POSSESSION[possessionStatus]],
  [
    'Deposit',
    ({ purpose, securityDepositPaise }) =>
      purpose === 'rent' && securityDepositPaise ? formatINR(securityDepositPaise) : null,
  ],
  ['Listed by', ({ listedBy }) => listedBy && POSTER[listedBy]],
];

export function compareRows(
  listings: readonly PublicListing[],
): { label: string; values: string[] }[] {
  return FACTS.flatMap(([label, fact]) => {
    const values = listings.map(fact);
    return values.some(Boolean)
      ? [{ label, values: values.map((value) => value || 'Not stated') }]
      : [];
  });
}

export function compareTitle(listings: readonly PublicListing[]): string {
  const isAllHomes = listings.every((listing) =>
    ['sale', 'rent', 'pg'].includes(pageKind(listing)),
  );
  return isAllHomes ? 'Compare homes' : 'Compare listings';
}
