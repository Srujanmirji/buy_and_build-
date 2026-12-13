import type { PublicListing } from '@buybuild/contracts/types';

type PropertyType = PublicListing['propertyType'];

/**
 * The kinds of property the forms ask different questions of. Shared, because
 * the post form, the owner's photo manager and the admin review all pick a
 * photo's tags by it.
 */
export type PropertyKind =
  | 'home'
  | 'house'
  | 'farmhouse'
  | 'office'
  | 'shop'
  | 'warehouse'
  | 'hospitality'
  | 'plot'
  | 'agricultural'
  | 'pg';

const KIND_OF: Record<PropertyType, PropertyKind> = {
  apartment: 'home',
  builder_floor: 'home',
  serviced_apartment: 'home',
  other_residential: 'home',
  villa: 'house',
  independent_house: 'house',
  duplex: 'home',
  penthouse: 'home',
  farmhouse: 'farmhouse',
  commercial_office: 'office',
  other_commercial: 'office',
  commercial_shop: 'shop',
  warehouse: 'warehouse',
  industrial: 'warehouse',
  hospitality: 'hospitality',
  plot: 'plot',
  agricultural: 'agricultural',
  pg: 'pg',
};

/** Null for no type yet, or one this client does not know. */
export function propertyKind(type: PropertyType | '' | (string & {})): PropertyKind | null {
  return Object.hasOwn(KIND_OF, type) ? KIND_OF[type as PropertyType] : null;
}
