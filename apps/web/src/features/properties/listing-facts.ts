import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea } from '@buybuild/utils/formatters';

export interface ListingFact {
  label: string;
  value: string;
}

const FURNISHING: Record<NonNullable<PublicListing['furnishing']>, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

const PARKING: Record<string, string> = {
  none: 'None',
  two_wheeler: 'Two-wheeler',
  four_wheeler: 'Car',
  both: 'Car and two-wheeler',
};

const POSSESSION: Record<NonNullable<PublicListing['possessionStatus']>, string> = {
  ready: 'Ready to move',
  under_construction: 'Under construction',
};

/** Land is measured by its plot; anything built on it, by the building. */
export const LAND_TYPES: ReadonlySet<PublicListing['propertyType']> = new Set(['plot', 'agricultural']);

/** A stored value in words: "north_east" → "North east". */
export function humanise(value: string): string {
  const words = value.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const suffix = ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/** "2nd of 4", "Ground of 4", or null when the poster did not say. */
export function floorLabel(floor: number | null | undefined, total: number | null | undefined): string | null {
  if (floor == null) return null;
  const at = floor === 0 ? 'Ground' : ordinal(floor);
  return total ? `${at} of ${total}` : at;
}

function ageLabel(years: number | null | undefined): string | null {
  if (years == null) return null;
  if (years === 0) return 'Under a year';
  return years === 1 ? '1 year' : `${years} years`;
}

/**
 * The details a buyer checks after price and size, in the order they check
 * them. Only what the poster gave: a fact we were not told is left out
 * rather than shown as a dash.
 */
export function listingFacts(listing: PublicListing): ListingFact[] {
  const isLand = LAND_TYPES.has(listing.propertyType);
  const candidates: Array<[string, string | null]> = [
    ['Carpet area', listing.carpetAreaSqft ? formatArea(listing.carpetAreaSqft) : null],
    // A plot's area is already the headline figure.
    ['Plot area', !isLand && listing.plotAreaSqft ? formatArea(listing.plotAreaSqft) : null],
    ['Floor', floorLabel(listing.propertyFloor, listing.totalFloors)],
    ['Facing', listing.facing ? humanise(listing.facing) : null],
    ['Age', ageLabel(listing.propertyAgeYears)],
    ['Balconies', listing.balconies == null ? null : `${listing.balconies}`],
    ['Furnishing', listing.furnishing ? FURNISHING[listing.furnishing] : null],
    ['Parking', listing.parking ? (PARKING[listing.parking] ?? humanise(listing.parking)) : null],
    ['Possession', listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null],
  ];

  return candidates
    .filter((candidate): candidate is [string, string] => candidate[1] !== null)
    .map(([label, value]) => ({ label, value }));
}


/** Sale price per square foot, in rupees: plots by plot area, buildings by built-up. */
export function ratePerSqft(listing: PublicListing): number | null {
  if (listing.purpose !== 'sale' || !listing.salePricePaise) return null;
  const area = LAND_TYPES.has(listing.propertyType) ? listing.plotAreaSqft : listing.builtUpAreaSqft;
  return area ? Math.round(listing.salePricePaise / 100 / area) : null;
}
