import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea } from '../../lib/area.ts';
import { AMENITIES } from '@buybuild/utils/listing-form/amenities';
import { OWNERSHIP_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { FACING_OPTIONS, TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';

/**
 * The filters on the "More filters" page. Their route and website URL keys are
 * the website's (property-filters.ts), so one reader and one writer serve both.
 */
export interface MoreFilters {
  /** PG only: beds in the room, any of '1' to '4'; '4' is four or more. */
  sharing: string[];
  /** Homes for sale, and land: RERA approved or registered. */
  isReraOnly: boolean;
  /** Homes for sale only: any of these. */
  ownership: (typeof OWNERSHIP_OPTIONS)[number]['value'][];
  /** At least this many: '' or '1' to '4'. */
  bathrooms: string;
  /** Sq ft, one of AREA_STOPS, or ''. */
  minArea: string;
  maxArea: string;
  /** One of FLOOR_STOPS, or ''. 0 is the ground floor. */
  minFloor: string;
  maxFloor: string;
  /** Built at most this many years ago: '' or one of AGES. */
  age: string;
  /** Any of these. */
  facing: NonNullable<PublicListing['facing']>[];
  parking: '' | 'four_wheeler' | 'two_wheeler';
  possession: '' | NonNullable<PublicListing['possessionStatus']>;
  transaction: '' | 'new' | 'resale';
  /** Amenity keys; a home must have them all, or any one when `isAnyAmenity`. */
  amenities: string[];
  isAnyAmenity: boolean;
  /** Rent only: who it must be open to. */
  tenant: '' | NonNullable<PublicListing['preferredTenants']>[number];
  hasPets: boolean;
  isNonVegOk: boolean;
  /** Rent only: '' | 'now' | '15' | '30' days from today. */
  available: '' | 'now' | '15' | '30';
}

export const NO_MORE: MoreFilters = {
  sharing: [],
  isReraOnly: false,
  ownership: [],
  bathrooms: '',
  minArea: '',
  maxArea: '',
  minFloor: '',
  maxFloor: '',
  age: '',
  facing: [],
  parking: '',
  possession: '',
  transaction: '',
  amenities: [],
  isAnyAmenity: false,
  tenant: '',
  hasPets: false,
  isNonVegOk: false,
  available: '',
};

export const SHARING = [
  { id: '1', label: 'Single room' },
  { id: '2', label: 'Twin sharing' },
  { id: '3', label: 'Triple sharing' },
  { id: '4', label: '4+ sharing' },
] as const;
export const OWNERSHIPS = OWNERSHIP_OPTIONS.map(({ value, label }) => ({ id: value, label }));

/** Who posted it, any of these: the website's URL words, and the API's. */
export const POSTED_BY = [
  { id: 'owner', label: 'Owner, not verified', query: 'owner_unverified' },
  { id: 'verified_owner', label: 'Owner, Verified by Buy N Build', query: 'owner_verified' },
  { id: 'bnb_agent', label: 'Checked agent or builder', query: 'bnb_verified_agent' },
  { id: 'any_agent', label: 'Any agent or builder', query: 'agent' },
] as const;
export type PostedBy = (typeof POSTED_BY)[number]['id'];

/** Everyone we have checked: what the "Checked by Buy N Build" switch asks for. */
export const CHECKED_POSTERS: PostedBy[] = ['verified_owner', 'bnb_agent'];
export const isCheckedOnly = (posted: readonly PostedBy[]): boolean =>
  posted.length === CHECKED_POSTERS.length &&
  CHECKED_POSTERS.every((kind) => posted.includes(kind));

/** In the website's order, so the order they were tapped in does not make another address. */
export const writePosted = (posted: readonly PostedBy[]): string | undefined =>
  POSTED_BY.filter(({ id }) => posted.includes(id))
    .map(({ id }) => id)
    .join(',') || undefined;

/** `agent` is the website's old word: nothing beside both checked kinds, any agent otherwise. */
export function readPosted(value: string): PostedBy[] {
  const posted = listOf(value, ids(POSTED_BY));
  const isOldAgent = value.split(',').includes('agent') && !isCheckedOnly(posted);
  return isOldAgent && !posted.includes('any_agent') ? [...posted, 'any_agent'] : posted;
}

export const postedLabel = (posted: readonly PostedBy[]): string =>
  isCheckedOnly(posted)
    ? 'Checked by us'
    : POSTED_BY.filter(({ id }) => posted.includes(id))
        .map(({ label }) => label)
        .join(' or ');

/** The website's stops: it drops any other value. */
export const AREA_STOPS = ['500', '750', '1000', '1500', '2000', '3000', '5000', '10000'];
export const FLOOR_STOPS = ['0', '1', '2', '5', '10', '20'];
export const BATHROOMS = ['1', '2', '3', '4'].map((id) => ({ id, label: `${id}+` }));
export const AGES = [
  { id: '0', label: 'Brand new' },
  { id: '1', label: 'Up to 1 year' },
  { id: '5', label: 'Up to 5 years' },
  { id: '10', label: 'Up to 10 years' },
];
export const PARKING = [
  { id: 'four_wheeler', label: 'Car parking' },
  { id: 'two_wheeler', label: 'Bike parking' },
] as const;
export const POSSESSIONS = [
  { id: 'ready', label: 'Ready to move' },
  { id: 'under_construction', label: 'Under construction' },
] as const;
export const TRANSACTIONS = [
  { id: 'new', label: 'New property' },
  { id: 'resale', label: 'Resale' },
] as const;
export const AVAILABLE = [
  { id: 'now', label: 'Available now' },
  { id: '15', label: 'Within 15 days' },
  { id: '30', label: 'Within 30 days' },
] as const;

/** The API counts no more than this many. */
export const MAX_AMENITIES = 8;

export const areaWords = (sqft: string) => formatArea(Number(sqft));
export const floorWords = (floor: string) => (floor === '0' ? 'Ground floor' : `Floor ${floor}`);
export const amenityLabel = (key: string) => AMENITIES[key]?.label ?? key;

const oneOf = <T extends string>(value: string, allowed: readonly T[]): T | '' =>
  allowed.find((each) => each === value) ?? '';
const listOf = <T extends string>(value: string, allowed: readonly T[]): T[] => [
  ...new Set(
    value.split(',').filter((item): item is T => (allowed as readonly string[]).includes(item)),
  ),
];
const ids = <T extends string>(options: readonly { id: T }[]) => options.map((option) => option.id);

/** From a URL's values. Anything unknown is dropped: a URL is user-editable. */
export function readMore(get: (key: string) => string): MoreFilters {
  return {
    sharing: listOf(get('sharing'), ids(SHARING)),
    isReraOnly: get('rera') === '1',
    ownership: listOf(get('ownership'), ids(OWNERSHIPS)),
    bathrooms: oneOf(get('bathrooms'), ids(BATHROOMS)),
    minArea: oneOf(get('minarea'), AREA_STOPS),
    maxArea: oneOf(get('maxarea'), AREA_STOPS),
    minFloor: oneOf(get('minfloor'), FLOOR_STOPS),
    maxFloor: oneOf(get('maxfloor'), FLOOR_STOPS),
    age: oneOf(get('age'), ids(AGES)),
    facing: listOf(
      get('facing'),
      FACING_OPTIONS.map((option) => option.value),
    ),
    parking: oneOf(get('parking'), ids(PARKING)),
    possession: oneOf(get('possession'), ids(POSSESSIONS)),
    transaction: oneOf(get('txn'), ids(TRANSACTIONS)),
    amenities: listOf(get('amenities'), Object.keys(AMENITIES)).slice(0, MAX_AMENITIES),
    isAnyAmenity: get('amenany') === '1',
    tenant: oneOf(
      get('tenant'),
      TENANT_OPTIONS.map((option) => option.value),
    ),
    hasPets: get('pets') === '1',
    isNonVegOk: get('nonveg') === '1',
    available: oneOf(get('available'), ids(AVAILABLE)),
  };
}

/** Every key, undefined when unset, so `router.setParams` clears an old value. */
export function writeMore(filters: MoreFilters): Record<string, string | undefined> {
  return {
    sharing: [...filters.sharing].sort().join(',') || undefined,
    rera: filters.isReraOnly ? '1' : undefined,
    ownership: [...filters.ownership].sort().join(',') || undefined,
    bathrooms: filters.bathrooms || undefined,
    minarea: filters.minArea || undefined,
    maxarea: filters.maxArea || undefined,
    minfloor: filters.minFloor || undefined,
    maxfloor: filters.maxFloor || undefined,
    age: filters.age || undefined,
    // Sorted, so the order they were tapped in does not make another address.
    facing: [...filters.facing].sort().join(',') || undefined,
    parking: filters.parking || undefined,
    possession: filters.possession || undefined,
    txn: filters.transaction || undefined,
    amenities: [...filters.amenities].sort().join(',') || undefined,
    amenany: filters.isAnyAmenity ? '1' : undefined,
    tenant: filters.tenant || undefined,
    pets: filters.hasPets ? '1' : undefined,
    nonveg: filters.isNonVegOk ? '1' : undefined,
    available: filters.available || undefined,
  };
}

function areaRange({ minArea, maxArea }: MoreFilters): string {
  if (minArea && maxArea)
    return `${areaWords(minArea).replace(' sq ft', '')} to ${areaWords(maxArea)}`;
  if (minArea) return `From ${areaWords(minArea)}`;
  return maxArea ? `Up to ${areaWords(maxArea)}` : '';
}

function floorRange({ minFloor, maxFloor }: MoreFilters): string {
  if (minFloor && maxFloor) {
    return minFloor === maxFloor
      ? floorWords(minFloor)
      : `${floorWords(minFloor)} to ${floorWords(maxFloor).toLowerCase()}`;
  }
  if (minFloor) return `${floorWords(minFloor)} and up`;
  return maxFloor ? `Up to ${floorWords(maxFloor).toLowerCase()}` : '';
}

/** One short label for each of these that is set, for the chips, the badge and a saved search. */
export function moreLabels(filters: MoreFilters): string[] {
  const label = <T extends string>(options: readonly { id: T; label: string }[], id: string) =>
    options.find((option) => option.id === id)?.label;
  const age = label(AGES, filters.age);
  const facing = FACING_OPTIONS.filter((option) => filters.facing.includes(option.value)).map(
    (option) => option.label,
  );
  const amenities = filters.amenities.map(amenityLabel);
  const chosen = (options: readonly { id: string; label: string }[], picked: readonly string[]) =>
    options
      .filter((option) => picked.includes(option.id))
      .map((option) => option.label)
      .join(', ');
  const available = label(AVAILABLE, filters.available);
  return [
    chosen(SHARING, filters.sharing),
    filters.isReraOnly ? 'RERA approved' : '',
    chosen(OWNERSHIPS, filters.ownership),
    filters.bathrooms ? `${filters.bathrooms}+ bathrooms` : '',
    areaRange(filters),
    floorRange(filters),
    age && filters.age !== '0' ? `${age} old` : age,
    facing.length > 0 ? `${facing.join(', ')} facing` : '',
    label(PARKING, filters.parking),
    label(POSSESSIONS, filters.possession),
    label(TRANSACTIONS, filters.transaction),
    amenities.length > 2
      ? `${filters.isAnyAmenity ? 'Any of ' : ''}${amenities.length} amenities`
      : amenities.join(filters.isAnyAmenity ? ' or ' : ', '),
    TENANT_OPTIONS.find((option) => option.value === filters.tenant)?.label,
    filters.hasPets ? 'Pets allowed' : '',
    filters.isNonVegOk ? 'Non-veg OK' : '',
    available && filters.available !== 'now' ? `Available ${available.toLowerCase()}` : available,
  ].filter((part): part is string => Boolean(part));
}
