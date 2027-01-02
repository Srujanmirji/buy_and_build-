import type { PublicListing } from '@buybuild/contracts/types';
import { SEARCH_AMENITY_KEYS } from '@buybuild/utils/listing-form/amenities';
import {
  MAX_AMENITIES,
  NO_MORE,
  POSTED_BY,
  moreLabels,
  type MoreFilters,
  type PostedBy,
} from './filterChoices.ts';

type Purpose = PublicListing['purpose'];
type PropertyType = PublicListing['propertyType'];
type Furnishing = NonNullable<PublicListing['furnishing']>;
export type SortOrder =
  'recent' | 'price_low_high' | 'price_high_low' | 'area_low_high' | 'area_high_low';

/**
 * What a buyer narrowed the list to. The names match the website's filters,
 * and `searchQuery` turns them into the same parameters, so a phone and a
 * browser asking the same question get the same homes.
 */
export interface SearchFilters extends MoreFilters {
  city: string;
  /** Free text, matched by the API against the title, locality and description. */
  q: string;
  propertyTypes: PropertyType[];
  /** '0' is a studio or 1 RK; '4' means four or more, as the API reads it. */
  bedrooms: string[];
  /** A Budget id, or '' for any price. */
  budget: string;
  furnishing: Furnishing[];
  isOwnerOnly: boolean;
  /** Who posted it, any of these. */
  posted: PostedBy[];
  /** Our team has seen an ownership document for it. Not about who posted it: `posted` is. */
  isOwnershipChecked: boolean;
  /** PGs only: who it is for. '' is anyone; a PG for anyone matches both. */
  pgFor: PgFor;
  /** PGs only: at least one meal included. */
  hasMeals: boolean;
  hasPhotosOnly: boolean;
  sort: SortOrder;
}

export type PgFor = '' | 'men' | 'women';

/** The website's Commercial tab (property-filters.ts), so a saved search means the same on both. */
export const COMMERCIAL_TYPES: PropertyType[] = [
  'commercial_office',
  'commercial_shop',
  'warehouse',
  'industrial',
  'hospitality',
  'other_commercial',
];
export const PLOT_TYPES: PropertyType[] = ['plot', 'agricultural'];

export const EMPTY_FILTERS: SearchFilters = {
  city: '',
  q: '',
  propertyTypes: [],
  bedrooms: [],
  budget: '',
  furnishing: [],
  isOwnerOnly: false,
  posted: [],
  isOwnershipChecked: false,
  pgFor: '',
  hasMeals: false,
  hasPhotosOnly: false,
  sort: 'recent',
  ...NO_MORE,
};

/** What a search is mostly looking at, which decides the filters that fit it. */
export function filterKind({
  propertyTypes,
}: Pick<SearchFilters, 'propertyTypes'>): keyof typeof SEARCH_AMENITY_KEYS {
  const isAll = (types: readonly PropertyType[]) =>
    propertyTypes.length > 0 && propertyTypes.every((type) => types.includes(type));
  if (isAll(['pg'])) return 'pg';
  if (isAll(COMMERCIAL_TYPES)) return 'commercial';
  return isAll(PLOT_TYPES) ? 'land' : 'home';
}

/** Which filters make sense here: a plot has no bathrooms, a sale no tenants. */
export function offeredFilters(purpose: Purpose, filters: Pick<SearchFilters, 'propertyTypes'>) {
  const kind = filterKind(filters);
  const isSale = purpose === 'sale';
  return {
    kind,
    /** Bedrooms, bathrooms, floor and age. */
    isHome: kind === 'home',
    hasFurnishing: kind === 'home' || kind === 'pg',
    /** Area, facing and sorting by size. A PG lets a bed. */
    isMeasured: kind !== 'pg',
    hasParking: kind === 'home' || kind === 'commercial',
    hasPossession: isSale && (kind === 'home' || kind === 'commercial'),
    hasResale: isSale && kind === 'home',
    hasSharing: kind === 'pg',
    hasRera: kind === 'land' || (isSale && kind === 'home'),
    hasOwnership: isSale && kind === 'home',
    hasTenantRules: !isSale && kind === 'home',
  };
}

/**
 * The filters with everything that does not fit this kind of search taken out.
 * A hidden filter must not narrow the list, count in the badge or be saved.
 */
export function fitting(purpose: Purpose, filters: SearchFilters): SearchFilters {
  const offered = offeredFilters(purpose, filters);
  const keys = SEARCH_AMENITY_KEYS[offered.kind];
  const amenities = filters.amenities.filter((key) => keys.includes(key)).slice(0, MAX_AMENITIES);
  const isSizeSort = filters.sort === 'area_low_high' || filters.sort === 'area_high_low';
  return {
    ...filters,
    ...(offered.isHome ? {} : { bedrooms: [], bathrooms: '', minFloor: '', maxFloor: '', age: '' }),
    ...(offered.hasFurnishing ? {} : { furnishing: [] }),
    ...(offered.isMeasured
      ? {}
      : { minArea: '', maxArea: '', facing: [], sort: isSizeSort ? 'recent' : filters.sort }),
    ...(offered.hasParking ? {} : { parking: '' }),
    ...(offered.hasPossession ? {} : { possession: '' }),
    ...(offered.hasResale ? {} : { transaction: '' }),
    ...(offered.hasTenantRules
      ? {}
      : { tenant: '', hasPets: false, isNonVegOk: false, available: '' }),
    ...(offered.kind === 'pg' ? {} : { pgFor: '', hasMeals: false }),
    ...(offered.hasSharing ? {} : { sharing: [] }),
    ...(offered.hasRera ? {} : { isReraOnly: false }),
    ...(offered.hasOwnership ? {} : { ownership: [] }),
    amenities,
    // Any of one is all of one.
    isAnyAmenity: filters.isAnyAmenity && amenities.length > 1,
  };
}

/** The calendar date on this phone, `days` from today. */
function dateAfter(today: Date, days: number): string {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** The API's ceilings on free text, city and paging; past them it ignores the value or the page. */
export const MAX_SEARCH_TEXT = 120;
export const MAX_SEARCH_OFFSET = 10_000;

/** The next page's offset, or null when the API would no longer serve it (it would repeat page one). */
export function nextSearchOffset(next: number | null): number | null {
  return next !== null && next <= MAX_SEARCH_OFFSET ? next : null;
}

const clampText = (text: string): string => text.trim().slice(0, MAX_SEARCH_TEXT).trim();

const RUPEE = 100;
const LAKH = 100_000 * RUPEE;
const CRORE = 100 * LAKH;
const THOUSAND = 1_000 * RUPEE;

interface Budget {
  id: string;
  label: string;
  minPaise?: number;
  maxPaise?: number;
}

/**
 * Budgets differ by purpose: a sale price and a monthly rent are not one scale.
 * The ids and amounts are the website's (budget-bands.ts), so a saved search's
 * budget means the same range on both.
 */
export const BUDGETS: Record<Purpose, readonly Budget[]> = {
  sale: [
    { id: 'under-50l', label: 'Under ₹50 L', maxPaise: 50 * LAKH },
    { id: '50l-1cr', label: '₹50 L – 1 Cr', minPaise: 50 * LAKH, maxPaise: CRORE },
    { id: '1cr-2.5cr', label: '₹1 – 2.5 Cr', minPaise: CRORE, maxPaise: 2.5 * CRORE },
    { id: '2.5cr-plus', label: 'Over ₹2.5 Cr', minPaise: 2.5 * CRORE },
  ],
  rent: [
    { id: 'under-10k', label: 'Under ₹10k', maxPaise: 10 * THOUSAND },
    { id: '10k-25k', label: '₹10k – 25k', minPaise: 10 * THOUSAND, maxPaise: 25 * THOUSAND },
    { id: '25k-50k', label: '₹25k – 50k', minPaise: 25 * THOUSAND, maxPaise: 50 * THOUSAND },
    { id: '50k-plus', label: 'Over ₹50k', minPaise: 50 * THOUSAND },
  ],
};

/**
 * What these filters ask /v1/listings/search, as its parameters. Without paging
 * or order, this is also what a saved search stores and its alert runs.
 */
export function searchParams(
  purpose: Purpose,
  asked: SearchFilters,
  today = new Date(),
): Record<string, string> {
  const filters = fitting(purpose, asked);
  const budget = BUDGETS[purpose].find((option) => option.id === filters.budget);
  const city = clampText(filters.city);
  const days = filters.available === 'now' ? 0 : Number(filters.available);
  const params: [string, string | number | undefined][] = [
    ['purpose', purpose],
    ['city', city || undefined],
    ['q', clampText(filters.q) || undefined],
    ['propertyType', filters.propertyTypes.join(',') || undefined],
    ['bedrooms', filters.bedrooms.join(',') || undefined],
    ['minPricePaise', budget?.minPaise],
    ['maxPricePaise', budget?.maxPaise],
    ['furnishing', filters.furnishing.join(',') || undefined],
    ['listedBy', filters.isOwnerOnly ? 'owner' : undefined],
    [
      'postedBy',
      POSTED_BY.filter(({ id }) => filters.posted.includes(id))
        .map(({ query }) => query)
        .join(',') || undefined,
    ],
    ['verified', filters.isOwnershipChecked ? 'true' : undefined],
    ['pgFor', filters.pgFor || undefined],
    ['food', filters.hasMeals ? 'true' : undefined],
    ['hasPhotos', filters.hasPhotosOnly ? 'true' : undefined],
    ['sharing', filters.sharing.join(',') || undefined],
    ['reraApproved', filters.isReraOnly ? 'true' : undefined],
    ['ownership', filters.ownership.join(',') || undefined],
    ['minBathrooms', filters.bathrooms || undefined],
    ['minAreaSqft', filters.minArea || undefined],
    ['maxAreaSqft', filters.maxArea || undefined],
    ['minFloor', filters.minFloor || undefined],
    ['maxFloor', filters.maxFloor || undefined],
    ['maxAgeYears', filters.age || undefined],
    ['facing', filters.facing.join(',') || undefined],
    ['parking', filters.parking || undefined],
    ['possession', filters.possession || undefined],
    ['transactionType', filters.transaction || undefined],
    ['amenities', filters.amenities.join(',') || undefined],
    ['amenitiesMatch', filters.isAnyAmenity ? 'any' : undefined],
    ['tenant', filters.tenant || undefined],
    ['pets', filters.hasPets ? 'true' : undefined],
    ['nonVeg', filters.isNonVegOk ? 'true' : undefined],
    ['availableBy', filters.available ? dateAfter(today, days) : undefined],
  ];

  return Object.fromEntries(
    params
      .filter((pair): pair is [string, string | number] => pair[1] !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
}

/**
 * What a saved search's alert runs. "Available within 15 days" is left out: as
 * a date it would be fixed on the day of saving, and hide homes posted later.
 */
export function savedQuery(purpose: Purpose, filters: SearchFilters): Record<string, string> {
  const { availableBy: _availableBy, ...query } = searchParams(purpose, filters);
  return query;
}

/** Listings per page of search: the API's ceiling. */
export const LISTING_PAGE_SIZE = 60;

/** The search's query string. `offset` is how many are already loaded; the first page sends none. */
export function searchQuery(purpose: Purpose, filters: SearchFilters, offset = 0): string {
  const { purpose: _purpose, ...rest } = searchParams(purpose, filters);
  const { sort } = fitting(purpose, filters);
  const ordered = {
    purpose,
    limit: String(LISTING_PAGE_SIZE),
    ...(offset > 0 ? { offset: String(offset) } : {}),
    ...rest,
    ...(sort === 'recent' ? {} : { sort }),
  };
  return Object.entries(ordered)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
}

/** How many filters narrow the list, for the "Filters (2)" button. Sort narrows nothing. */
export function activeFilterCount(filters: SearchFilters): number {
  return (
    [
      filters.city.trim() !== '',
      filters.q.trim() !== '',
      filters.propertyTypes.length > 0,
      filters.bedrooms.length > 0,
      filters.budget !== '',
      filters.furnishing.length > 0,
      filters.isOwnerOnly,
      filters.posted.length > 0,
      filters.isOwnershipChecked,
      filters.pgFor !== '',
      filters.hasMeals,
      filters.hasPhotosOnly,
    ].filter(Boolean).length + moreLabels(filters).length
  );
}

/** The list with `value` added, or removed if it was there. */
export function toggled<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
