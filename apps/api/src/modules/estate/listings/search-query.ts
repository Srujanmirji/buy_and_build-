import type { ListingSearch } from './listings.repository.js';

/** More than this many amenities in one search is a stuck key, not a shopper. */
const MAX_AMENITIES = 8;
/** A page of search results is 1 to 60 listings. */
export const MAX_SEARCH_LIMIT = 60;
/** Deeper than this is a scraper, not a shopper; Postgres would scan it all. */
export const MAX_SEARCH_OFFSET = 10_000;

/** YYYY-MM-DD that is a real day — 2026-02-30 is not a date to filter by. */
function isCalendarDate(value: string | undefined): value is string {
  if (value === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

/**
 * `agent_verified` comes from stored searches and older clients. "Verified only"
 * sent it beside both verified kinds, where it must not widen the result; alone
 * it meant agents.
 */
type PostedByWord = NonNullable<ListingSearch['postedBy']>[number] | 'agent_verified';

function currentPostedBy(kinds: PostedByWord[] | undefined): ListingSearch['postedBy'] {
  if (!kinds?.includes('agent_verified')) return kinds as ListingSearch['postedBy'];
  const rest = kinds.filter((kind) => kind !== 'agent_verified' && kind !== 'agent');
  const verifiedOnly =
    !rest.includes('owner_unverified') && rest.includes('owner_verified') && rest.includes('bnb_verified_agent');
  return (verifiedOnly ? rest : [...rest, 'agent']) as ListingSearch['postedBy'];
}

/**
 * The search filters a request's query string asks for.
 *
 * Shared by the public search route and the saved-search alert job, so a saved
 * search means exactly what the same URL means. Unknown values are dropped, not
 * refused: a stale filter in a shared link should still show results.
 */
export function parseSearchQuery(raw: Record<string, unknown>): ListingSearch {
  // A repeated key (?city=a&city=b) or a bracketed one arrives as an array or object: dropped, never a 500.
  const query: Record<string, string | undefined> = Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  /** A budget or area bound only counts if it is a whole, non-negative number. */
  const asPaise = (value: string | undefined) => {
    const paise = Number(value);
    // Safe integers only: 1e21 is an "integer" to JS but overflows the bigint column.
    // Blank is a filter left empty: Number('') is 0, which would hide every listing.
    return value?.trim() && Number.isSafeInteger(paise) && paise >= 0 ? paise : undefined;
  };

  /** A whole number from min to max, or nothing: a stray limit or offset falls back to the default. */
  const asWhole = (value: string | undefined, min: number, max: number) => {
    const whole = asPaise(value);
    return whole !== undefined && whole >= min ? Math.min(whole, max) : undefined;
  };

  /** A floor is a whole number, basements negative: -5 to 200, as the post form allows. */
  const asFloor = (value: string | undefined) => {
    const floor = Number(value);
    return value?.trim() && Number.isInteger(floor) && floor >= -5 && floor <= 200 ? floor : undefined;
  };

  /** Age is a smallint column: 0 to 200, as the contract says. */
  const asAge = (value: string | undefined) => {
    const years = asPaise(value);
    return years !== undefined && years <= 200 ? years : undefined;
  };

  const asAmenities =(value: string | undefined) => {
    const keys = [...new Set((value ?? '').split(',').map((part) => part.trim()))]
      .filter((part) => /^[a-z][a-z0-9_]{1,39}$/.test(part))
      .slice(0, MAX_AMENITIES);
    return keys.length ? keys : undefined;
  };

  const asEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
    value !== undefined && (allowed as readonly string[]).includes(value)
      ? (value as T)
      : undefined;

  /**
   * "2,3" → ['2', '3']. Unknown values are dropped rather than refused: a
   * shared link with a stale filter should still show results.
   */
  const asList = <T extends string>(value: string | undefined, allowed: readonly T[]) => {
    const picked = (value ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter((part): part is T => (allowed as readonly string[]).includes(part));
    return picked.length ? [...new Set(picked)] : undefined;
  };

  return {
    city: query.city?.trim() || undefined,
    q: query.q?.trim() || undefined,
    purpose: asEnum(query.purpose, ['sale', 'rent'] as const),
    propertyType: asList(query.propertyType, [
      'apartment', 'villa', 'plot', 'commercial_office',
      'commercial_shop', 'warehouse', 'industrial', 'agricultural',
      'builder_floor', 'serviced_apartment', 'farmhouse', 'other_residential',
      'hospitality', 'other_commercial', 'pg', 'independent_house', 'duplex', 'penthouse',
    ] as const),
    sort: asEnum(query.sort, [
      'recent', 'price_low_high', 'price_high_low', 'area_low_high', 'area_high_low',
    ] as const),
    minPricePaise: asPaise(query.minPricePaise),
    maxPricePaise: asPaise(query.maxPricePaise),
    bedrooms: asList(query.bedrooms, ['0', '1', '2', '3', '4'] as const)?.map(Number),
    furnishing: asList(query.furnishing, [
      'unfurnished', 'semi_furnished', 'fully_furnished',
    ] as const),
    minBathrooms: asList(query.minBathrooms, ['1', '2', '3', '4'] as const)?.map(Number)[0],
    facing: asList(query.facing, [
      'north', 'south', 'east', 'west', 'north_east', 'north_west', 'south_east', 'south_west',
    ] as const),
    transactionType: asEnum(query.transactionType, ['new', 'resale'] as const),
    ownership: asList(query.ownership, [
      'freehold', 'leasehold', 'cooperative_society', 'power_of_attorney',
    ] as const),
    // Keys are the listing form's amenity keys; a bad key is dropped, and at most eight count.
    amenities: asAmenities(query.amenities),
    amenitiesMatch: asEnum(query.amenitiesMatch, ['any', 'all'] as const),
    minFloor: asFloor(query.minFloor),
    maxFloor: asFloor(query.maxFloor),
    maxAgeYears: asAge(query.maxAgeYears),
    reraApproved: query.reraApproved === 'true' ? true : undefined,
    possession: asEnum(query.possession, ['ready', 'under_construction'] as const),
    parking: asEnum(query.parking, ['two_wheeler', 'four_wheeler'] as const),
    listedBy: asEnum(query.listedBy, ['owner'] as const),
    verified: query.verified === 'true' ? true : undefined,
    postedBy: currentPostedBy(asList(query.postedBy, ['owner_unverified', 'owner_verified', 'agent', 'agent_verified', 'bnb_verified_agent'] as const)),
    tenant: asEnum(query.tenant, ['family', 'bachelor_men', 'bachelor_women', 'company'] as const),
    pets: query.pets === 'true' ? true : undefined,
    nonVeg: query.nonVeg === 'true' ? true : undefined,
    pgFor: asEnum(query.pgFor, ['men', 'women'] as const),
    food: query.food === 'true' ? true : undefined,
    sharing: asList(query.sharing, ['1', '2', '3', '4'] as const)?.map(Number),
    availableBy: isCalendarDate(query.availableBy) ? query.availableBy : undefined,
    // Whole sq ft, read with the same check as an amount.
    minAreaSqft: asPaise(query.minAreaSqft),
    maxAreaSqft: asPaise(query.maxAreaSqft),
    hasPhotos: query.hasPhotos === 'true' ? true : undefined,
    limit: asWhole(query.limit, 1, MAX_SEARCH_LIMIT),
    offset: asWhole(query.offset, 0, MAX_SEARCH_OFFSET),
  };
}
