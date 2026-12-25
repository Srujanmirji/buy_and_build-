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
      /** The words where there is no amount: a rent has no price to work it from. */
      missing: listing.purpose === 'rent' ? DOES_NOT_APPLY : NOT_STATED,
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

const NOT_STATED = 'Not stated';
const DOES_NOT_APPLY = 'Does not apply';

type Fact = (listing: PublicListing) => string | null | undefined;
type Cannot = (listing: PublicListing) => boolean;

const isLand: Cannot = (listing) => pageKind(listing) === 'land';

/** A fact, and when a listing that does not give it could not have. */
const FACTS: readonly [string, Fact, Cannot?][] = [
  [
    'Bedrooms',
    ({ bedrooms }) => (bedrooms == null ? null : bedrooms === 0 ? '1 RK' : String(bedrooms)),
    (listing) => isLand(listing) || pageKind(listing) === 'commercial',
  ],
  ['Bathrooms', ({ bathrooms }) => (bathrooms ? String(bathrooms) : null), isLand],
  ['Facing', ({ facing }) => (facing ? humanise(facing) : null)],
  ['Parking', (listing) => listingSpecs(listing).find((spec) => spec.label === 'Parking')?.value],
  ['Furnishing', furnishingLabel, isLand],
  [
    'Possession',
    ({ possessionStatus }) => possessionStatus && POSSESSION[possessionStatus],
    ({ purpose }) => purpose !== 'sale',
  ],
  [
    'Deposit',
    ({ purpose, securityDepositPaise }) =>
      purpose === 'rent' && securityDepositPaise ? formatINR(securityDepositPaise) : null,
    ({ purpose }) => purpose === 'sale',
  ],
  ['Listed by', ({ listedBy }) => listedBy && POSTER[listedBy]],
];

export function compareRows(
  listings: readonly PublicListing[],
): { label: string; values: string[] }[] {
  return FACTS.flatMap(([label, fact, cannot]) => {
    const values = listings.map(fact);
    if (!values.some(Boolean)) return [];
    const words = listings.map(
      (listing, at) => values[at] || (cannot?.(listing) ? DOES_NOT_APPLY : NOT_STATED),
    );
    return [{ label, values: words }];
  });
}

export function compareTitle(listings: readonly PublicListing[]): string {
  const isAllHomes = listings.every((listing) =>
    ['sale', 'rent', 'pg'].includes(pageKind(listing)),
  );
  return isAllHomes ? 'Compare homes' : 'Compare listings';
}

/** What the rest of the page calls them, to match its title. */
export const compareNoun = (title: string): 'home' | 'listing' =>
  title === 'Compare homes' ? 'home' : 'listing';

/** "See home" where a column holds it on one line, else "See": the spoken label has the whole name. */
export function seeLabel(
  noun: 'home' | 'listing',
  columns: number,
  width: number,
  fontScale: number,
): string {
  // Two 20 margins and 8 between columns; a pill button's padding and border take 31.
  const room = (width - 40 - 8 * (columns - 1)) / columns - 31;
  // The words' widths in the button's face at normal text size.
  return (noun === 'home' ? 70 : 88) * fontScale <= room ? `See ${noun}` : 'See';
}

/** Whether a bar is tall enough to hold "Lowest": its line, the plate's padding and the bar's own. */
export const isPlateInBar = (height: number, fontScale: number): boolean =>
  height >= 18 * fontScale + 18;

/** The cards under "Also picked": what was held when the sheet opened stays, ticked or not. */
export const otherPicks = (
  held: readonly string[],
  picks: readonly string[],
  shown: readonly (string | undefined)[],
): string[] => [...new Set([...held, ...picks])].filter((code) => !shown.includes(code));
