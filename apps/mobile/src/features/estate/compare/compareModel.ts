import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, formatPropertyPrice, listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '../../../lib/area.ts';
import { humanise, ratePerSqft } from '@buybuild/utils/listing-facts';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  estimateEmi,
} from '@buybuild/utils/loan';
import { pageKind } from '../detail/detailModel.ts';
import { POSSESSION, POSTER, homeName } from '../listingCard.ts';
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

const NOT_STATED = 'Not stated';
const DOES_NOT_APPLY = 'Does not apply';

type Fact = (listing: PublicListing) => string | null | undefined;
type Cannot = (listing: PublicListing) => boolean;

const isLand: Cannot = (listing) => pageKind(listing) === 'land';

export interface CompareRow {
  label: string;
  values: string[];
  /** Which one has the better number; null when none stands out, or the row has no better. */
  best: number | null;
}

/** A fact in words, and when a listing that does not give it could not have. */
function wordRow(
  listings: readonly PublicListing[],
  label: string,
  fact: Fact,
  cannot?: Cannot,
): CompareRow[] {
  const values = listings.map(fact);
  if (!values.some(Boolean)) return [];
  return [
    {
      label,
      values: listings.map(
        (listing, at) => values[at] || (cannot?.(listing) ? DOES_NOT_APPLY : NOT_STATED),
      ),
      best: null,
    },
  ];
}

/** The same for a number, with the lowest or the highest picked out. */
function numberRow(
  listings: readonly PublicListing[],
  label: string,
  number: (listing: PublicListing) => number | null | undefined,
  words: (value: number) => string,
  pick: (...numbers: number[]) => number,
  cannot?: Cannot,
): CompareRow[] {
  const numbers = listings.map((listing) => number(listing) ?? null);
  const best = only(numbers, pick);
  return wordRow(
    listings,
    label,
    (listing) => {
      const value = number(listing) ?? null;
      return value === null ? null : words(value);
    },
    cannot,
  ).map((row) => ({ ...row, best: best === null ? null : numbers.indexOf(best) }));
}

const isNotSale: Cannot = ({ purpose }) => purpose !== 'sale';
const isSale: Cannot = ({ purpose }) => purpose === 'sale';
const estimate = ({ purpose, salePricePaise, propertyType }: PublicListing) =>
  purpose === 'sale' ? estimateEmi(salePricePaise, propertyType) : null;
const areaOf = (listing: PublicListing) => listedAreaSqft(listing) ?? listing.plotAreaSqft ?? null;
const areaWords = (sqft: number) => formatArea(sqft);

/** What is set side by side, in groups. A row shows only when some listing states it; a group, when it has a row. */
export function compareGroups(
  listings: readonly PublicListing[],
): { title: string; rows: CompareRow[] }[] {
  const row = (label: string, fact: Fact, cannot?: Cannot) =>
    wordRow(listings, label, fact, cannot);
  const number = (
    label: string,
    value: (listing: PublicListing) => number | null | undefined,
    words: (value: number) => string,
    pick: (...numbers: number[]) => number,
    cannot?: Cannot,
  ) => numberRow(listings, label, value, words, pick, cannot);

  const groups = [
    {
      title: 'Money',
      rows: [
        ...number(
          'Price',
          ({ purpose, salePricePaise }) => (purpose === 'sale' ? salePricePaise : null),
          formatPropertyPrice,
          Math.min,
          isNotSale,
        ),
        ...number(
          'Rent, each month',
          ({ purpose, monthlyRentPaise }) => (purpose === 'sale' ? null : monthlyRentPaise),
          formatINR,
          Math.min,
          isSale,
        ),
        ...number(
          'For each sq ft',
          ratePerSqft,
          (rupees) => formatINR(rupees * 100),
          Math.min,
          isNotSale,
        ),
        ...number(
          'The most a bank may lend',
          (listing) => estimate(listing)?.loanPaise,
          formatPropertyPrice,
          () => NaN,
          isNotSale,
        ),
        ...number(
          `That loan each month, ${EMI_ASSUMED_YEARS} years at ${EMI_ASSUMED_ANNUAL_RATE_PERCENT}%`,
          (listing) => estimate(listing)?.emiPaise,
          formatINR,
          Math.min,
          isNotSale,
        ),
        ...number(
          'Deposit',
          ({ purpose, securityDepositPaise }) =>
            purpose === 'rent' ? securityDepositPaise || null : null,
          formatINR,
          Math.min,
          isSale,
        ),
      ],
    },
    {
      title: 'Space',
      rows: [
        ...number('Size', areaOf, areaWords, Math.max),
        ...number(
          'Bedrooms',
          ({ bedrooms }) => bedrooms,
          (count) => (count === 0 ? '1 RK' : String(count)),
          Math.max,
          (listing) => isLand(listing) || pageKind(listing) === 'commercial',
        ),
        ...number('Bathrooms', ({ bathrooms }) => bathrooms || null, String, Math.max, isLand),
        ...row(
          'Parking',
          (listing) => listingSpecs(listing).find((spec) => spec.label === 'Parking')?.value,
        ),
        ...row('Furnishing', furnishingLabel, isLand),
      ],
    },
    {
      title: 'Moving in',
      rows: [
        ...row(
          'Possession',
          ({ possessionStatus }) => possessionStatus && POSSESSION[possessionStatus],
          isNotSale,
        ),
        ...row('Facing', ({ facing }) => (facing ? humanise(facing) : null)),
        ...row('Listed by', ({ listedBy }) => listedBy && POSTER[listedBy]),
      ],
    },
  ];
  return groups.filter(({ rows }) => rows.length > 0);
}

/** Two homes for sale in a sentence or two: which is larger, and which costs less. Null when there is nothing plain to say. */
export function inShort(listings: readonly PublicListing[]): string | null {
  const [one, two] = listings;
  if (listings.length !== 2 || !one || !two || one.purpose !== 'sale' || two.purpose !== 'sale')
    return null;
  const names = [one, two].map((listing) => homeName(listing));
  const isSameName = names[0] === names[1];
  const say = (at: number) =>
    isSameName ? `The ${at === 0 ? 'first' : 'second'}` : `The ${names[at]}`;
  const [area1, area2] = [areaOf(one), areaOf(two)];
  const [price1, price2] = [one.salePricePaise, two.salePricePaise];
  const lines = [
    area1 && area2 && area1 !== area2
      ? `${say(area1 > area2 ? 0 : 1)} gives ${areaWords(Math.abs(area1 - area2))} more.`
      : null,
    price1 && price2 && price1 !== price2
      ? `${say(price1 < price2 ? 0 : 1)} costs ${formatPropertyPrice(Math.abs(price1 - price2))} less.`
      : null,
  ].filter(Boolean);
  return lines.length > 0 ? lines.join(' ') : null;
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

/** The cards under "Also picked": what was held when the sheet opened stays, ticked or not. */
export const otherPicks = (
  held: readonly string[],
  picks: readonly string[],
  shown: readonly (string | undefined)[],
): string[] => [...new Set([...held, ...picks])].filter((code) => !shown.includes(code));
