import { PROPERTY_TABS, type PropertyTab } from '../../shared/lib/property-filters';

/**
 * The search vocabulary the properties pages link with.
 *
 * Every link here speaks the same URL as `listingQueryFromParams`, so a link
 * from the menu, a city tile or a budget card lands on a search the server can
 * actually run — not a filter the API has never heard of.
 */
export const SEARCH_TABS: ReadonlyArray<readonly [PropertyTab, string]> = [
  ['buy', 'Buy'],
  ['rent', 'Rent'],
  ['pg', 'PG / Co-living'],
  ['commercial', 'Commercial'],
  ['plots', 'Plots / Land'],
];

/** Home types a buyer or tenant can narrow to. Plots and commercial are tabs. */
export const HOME_TYPES = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'villa', label: 'Independent house / Villa' },
  { value: 'independent_house', label: 'Independent house' },
  { value: 'duplex', label: 'Duplex' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'builder_floor', label: 'Builder floor' },
  { value: 'serviced_apartment', label: 'Serviced apartment' },
  { value: 'farmhouse', label: 'Farmhouse' },
] as const;

/** A section of the properties landing page for a city, such as `localities`. */
export function landingUrl(city: string, section: string): string {
  return `/properties?${new URLSearchParams({ city })}#${section}`;
}

/** A search, on the results page. */
export function propertyUrl(city: string, values: Record<string, string> = {}): string {
  return `/properties/search?${new URLSearchParams({ city, ...values })}`;
}

export function isPropertyTab(value: string): value is PropertyTab {
  return PROPERTY_TABS.includes(value as PropertyTab);
}
