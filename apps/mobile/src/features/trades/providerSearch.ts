import type { PublicProvider } from '@buybuild/contracts/types';
import { tradeCategories } from './catalogue.ts';

/** One screenful and a bit; the next page is a button press away. */
export const PROVIDER_PAGE_SIZE = 24;

/** The API refuses longer words. */
export const SEARCH_WORDS_MAX = 120;

export interface ProviderFilter {
  /** Null means every trade. */
  trade: PublicProvider['category'] | null;
  /** A district; null means all of India. */
  city: string | null;
  /** Neighbourhoods inside that district; empty means all of it. */
  areas?: readonly string[];
  /** Words looked for in the trade, the business's name and its place. */
  q?: string;
}

/**
 * `offset` is how many are already on screen. Newest first, as on the website:
 * left out, the server orders by a rating the app never shows.
 */
export function providerSearchPath(
  { trade, city, areas = [], q = '' }: ProviderFilter,
  offset = 0,
): string {
  const query = new URLSearchParams({
    limit: String(PROVIDER_PAGE_SIZE),
    offset: String(offset),
    sort: 'recent',
  });
  if (trade !== null) query.set('category', tradeCategories(trade));
  if (city !== null) query.set('city', city);
  if (city !== null && areas.length > 0) query.set('area', areas.join(','));
  if (q.trim() !== '') query.set('q', q.trim().slice(0, SEARCH_WORDS_MAX));
  return `/v1/providers/search?${query.toString()}`;
}

/** Whether asking about the pincode again may work: not once the server has said there is no such pincode. */
export function canRetryLookup(cause: Error | null): boolean {
  return cause !== null && (cause as { status?: unknown }).status !== 404;
}

/** Which district the directory is for, and whether that is known yet. */
export function searchArea({
  pincode,
  isAll,
  district,
  hasFailed,
}: {
  pincode: string | null;
  /** The person asked for every area. */
  isAll: boolean;
  district: string | undefined;
  /** The pincode could not be looked up: every area is better than none. */
  hasFailed: boolean;
}): { city: string | null; isReady: boolean } {
  if (pincode === null || isAll) return { city: null, isReady: true };
  return { city: district ?? null, isReady: district !== undefined || hasFailed };
}

/** Why Show is off beside a pincode box, or nothing once it can be used. */
export const pincodeWhy = (typed: string, button = 'Show'): string =>
  /^[1-9][0-9]{5}$/.test(typed) ? '' : `Enter a 6-digit pincode to use ${button}.`;

/** The line under "Where is the site?": what is still to type, where the number came from, or what comes next. */
export function siteNote({
  typed,
  pincode,
  isFromAccount,
  city,
}: {
  typed: string;
  /** The one in use, and whether the account gave it. */
  pincode: string | null;
  isFromAccount: boolean;
  /** Picked by name, so its own pincode is still to be typed. */
  city?: string;
}): string {
  const why = pincodeWhy(typed, 'Show shops');
  if (why) return city ? `${city} has many pincodes. ${why}` : why;
  return isFromAccount && typed === pincode
    ? 'From your account. Change it here for a site somewhere else.'
    : 'Tap Show shops to see who serves this pincode.';
}

/** What the pincode box says about the list below it, which speaks for itself until it is loaded. */
export function areaNote({
  pincode,
  isAll,
  district,
  hasFailed,
  isListed,
}: {
  pincode: string | null;
  isAll: boolean;
  district: string | null;
  hasFailed: boolean;
  /** The list below has loaded, even if it is empty. */
  isListed: boolean;
}): string {
  if (pincode === null) return 'Enter your pincode to see businesses in your district.';
  if (hasFailed) {
    return isListed
      ? 'We could not look up that pincode, so businesses from all areas are listed.'
      : 'We could not look up that pincode.';
  }
  if (district === null) return 'Finding your district…';
  return isAll ? 'Businesses from all areas.' : `Businesses in ${district}.`;
}

/**
 * The page to come back to after signing in, with the filters its route holds;
 * the path alone would land on an unfiltered list.
 */
export function signInReturn(
  pathname: string,
  params: Readonly<Record<string, string | string[] | undefined>>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // `/trades/plumbers` and `/properties/PROP-1` already name these.
    if (key === 'code' || (key === 'trade' && pathname.startsWith('/trades/'))) continue;
    if (typeof value === 'string' && value !== '') query.set(key, value);
  }
  const text = query.toString();
  return text === '' ? pathname : `${pathname}?${text}`;
}
