import type { PublicListing } from '@buybuild/contracts/types';
import { formatPropertyPrice, formatSqft } from '../../lib/money.ts';

type PropertyType = PublicListing['propertyType'];

/**
 * What each property type is called, here and on the form that posts one.
 *
 * Moved out of `sell/property.tsx` when the browse screens needed the same
 * words. Two copies is how a listing posted as "Shop or showroom" comes back
 * labelled "commercial_shop".
 */
export const PROPERTY_TYPES: readonly { id: PropertyType; label: string }[] = [
  { id: 'apartment', label: 'Apartment' },
  { id: 'villa', label: 'Villa or independent house' },
  { id: 'plot', label: 'Plot or land' },
  { id: 'commercial_office', label: 'Commercial office' },
  { id: 'commercial_shop', label: 'Shop or showroom' },
  { id: 'warehouse', label: 'Warehouse' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'agricultural', label: 'Agricultural land' },
];

export function propertyTypeLabel(id: PropertyType): string {
  return PROPERTY_TYPES.find((type) => type.id === id)?.label ?? id;
}

/**
 * The headline number, or an honest absence of one.
 *
 * A listing for rent quotes its monthly rent; one for sale, its price. A
 * posting without either says so rather than showing ₹0 — every one of the
 * listings live today has a price, but nothing in the schema promises it.
 */
export function listingPrice(listing: PublicListing): string {
  if (listing.purpose === 'rent') {
    return listing.monthlyRentPaise == null
      ? 'Rent on request'
      : `${formatPropertyPrice(listing.monthlyRentPaise)}/month`;
  }

  return listing.salePricePaise == null
    ? 'Price on request'
    : formatPropertyPrice(listing.salePricePaise);
}

/**
 * The short facts line under a card: type, bedrooms, area.
 *
 * Only what was filled in. None of the eight listings live today have
 * bedrooms or area, and "0 BHK · 0 sq ft" would be inventing a property that
 * nobody described.
 */
export function listingFacts(listing: PublicListing): string[] {
  const facts = [propertyTypeLabel(listing.propertyType)];

  if (listing.bedrooms != null && listing.bedrooms > 0) facts.push(`${listing.bedrooms} BHK`);
  if (listing.builtUpAreaSqft != null && listing.builtUpAreaSqft > 0) {
    facts.push(formatSqft(listing.builtUpAreaSqft));
  }

  return facts;
}

/** Where it is, at the precision the server allows — never the exact address. */
export function listingPlace(listing: PublicListing): string {
  return [listing.localityPublic, listing.city].filter((part) => part.trim() !== '').join(', ');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "1 Sep 2026", in the phone's own time zone.
 *
 * By hand, for the same reason `formatPaise` is: an engine without full
 * locale data does not fail on `toLocaleDateString('en-IN')`, it quietly
 * prints a different format. Null for a listing that has no date, rather than
 * the epoch.
 */
export function formatListedDate(iso: string | null): string | null {
  if (iso === null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
