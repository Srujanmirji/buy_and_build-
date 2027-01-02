import type { PublicListing } from '@buybuild/contracts/types';
import {
  BUDGETS,
  EMPTY_FILTERS,
  fitting,
  type PgFor,
  type SearchFilters,
  type SortOrder,
} from './searchFilters.ts';
import { readMore, readPosted, writeMore, writePosted } from './filterChoices.ts';

type Purpose = PublicListing['purpose'];
type PropertyType = PublicListing['propertyType'];
type Furnishing = SearchFilters['furnishing'][number];
export type RouteParams = Record<string, string | string[] | undefined>;

export const ALL_TYPES: readonly PropertyType[] = [
  'apartment',
  'villa',
  'plot',
  'commercial_office',
  'commercial_shop',
  'warehouse',
  'industrial',
  'agricultural',
  'builder_floor',
  'serviced_apartment',
  'farmhouse',
  'other_residential',
  'hospitality',
  'other_commercial',
  'pg',
  'independent_house',
  'duplex',
  'penthouse',
];
const BEDROOMS = ['0', '1', '2', '3', '4'];
const FURNISHINGS: readonly Furnishing[] = ['unfurnished', 'semi_furnished', 'fully_furnished'];
const PG_FOR: readonly PgFor[] = ['men', 'women'];
const SORTS: readonly SortOrder[] = [
  'recent',
  'price_low_high',
  'price_high_low',
  'area_low_high',
  'area_high_low',
];

/**
 * The Search screen's filters as its route parameters: filter state lives in
 * the URL (project rule), so Back and a shared link restore it exactly.
 *
 * Not the website URL a saved search keeps: that one is only an entry point,
 * read once into these.
 *
 * Every key is present, undefined when unset, because `router.setParams`
 * merges and only an undefined clears an old value.
 */
export function toRouteParams(
  purpose: Purpose,
  filters: SearchFilters,
): Record<string, string | undefined> {
  const list = (values: readonly string[]) => (values.length > 0 ? values.join(',') : undefined);
  return {
    purpose,
    city: filters.city.trim() || undefined,
    q: filters.q.trim() || undefined,
    types: list(filters.propertyTypes),
    bhk: list(filters.bedrooms),
    budget: filters.budget || undefined,
    furnishing: list(filters.furnishing),
    owner: filters.isOwnerOnly ? '1' : undefined,
    posted: writePosted(filters.posted),
    verified: filters.isOwnershipChecked ? '1' : undefined,
    pgfor: filters.pgFor || undefined,
    food: filters.hasMeals ? '1' : undefined,
    photos: filters.hasPhotosOnly ? '1' : undefined,
    sort: filters.sort === 'recent' ? undefined : filters.sort,
    ...writeMore(filters),
  };
}

/** Route parameters back into a search. Anything unknown is dropped: a URL is user-editable. */
export function fromRouteParams(params: RouteParams): { purpose: Purpose; filters: SearchFilters } {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? '';
  };
  const many = <T extends string>(key: string, allowed: readonly T[]) => [
    ...new Set(
      one(key)
        .split(',')
        .filter((item): item is T => (allowed as readonly string[]).includes(item)),
    ),
  ];
  const purpose: Purpose = one('purpose') === 'rent' ? 'rent' : 'sale';
  const budget = one('budget');

  return {
    purpose,
    filters: fitting(purpose, {
      ...EMPTY_FILTERS,
      city: one('city').trim(),
      q: one('q').trim(),
      propertyTypes: many('types', ALL_TYPES),
      bedrooms: many('bhk', BEDROOMS),
      budget: BUDGETS[purpose].some((band) => band.id === budget) ? budget : '',
      furnishing: many('furnishing', FURNISHINGS),
      isOwnerOnly: one('owner') === '1',
      posted: readPosted(one('posted')),
      isOwnershipChecked: one('verified') === '1',
      pgFor: PG_FOR.find((option) => option === one('pgfor')) ?? '',
      hasMeals: one('food') === '1',
      hasPhotosOnly: one('photos') === '1',
      sort: SORTS.find((order) => order === one('sort')) ?? 'recent',
      ...readMore(one),
    }),
  };
}
