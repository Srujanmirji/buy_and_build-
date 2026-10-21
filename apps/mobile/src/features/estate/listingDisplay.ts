import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';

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
export function listingPrice(
  listing: Pick<PublicListing, 'purpose' | 'salePricePaise' | 'monthlyRentPaise'>,
): string {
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
 * bedrooms or area, and "0 BHK · 0 sq.ft" would be inventing a property that
 * nobody described.
 */
export function listingFacts(listing: PublicListing): string[] {
  const facts = [propertyTypeLabel(listing.propertyType)];

  if (listing.bedrooms != null && listing.bedrooms > 0) facts.push(`${listing.bedrooms} BHK`);
  if (listing.builtUpAreaSqft != null && listing.builtUpAreaSqft > 0) {
    facts.push(formatArea(listing.builtUpAreaSqft));
  }

  return facts;
}

/** Where it is, at the precision the server allows — never the exact address. */
export function listingPlace(listing: PublicListing): string {
  return [listing.localityPublic, listing.city].filter((part) => part.trim() !== '').join(', ');
}

/**
 * A poster's own listing, in words — the public screens only ever see
 * "published", but the owner sees every state theirs passes through.
 *
 * The contract types status as a plain string, so an unknown one falls back
 * to itself rather than to a confident wrong label.
 */
const LISTING_STATUS: Record<string, string> = {
  draft: 'Draft — not submitted',
  pending_review: 'Waiting for review',
  under_review: 'Being reviewed',
  published: 'Live',
  changes_required: 'Changes needed',
  paused: 'Paused',
  unavailable: 'No longer available',
  rejected: 'Taken down',
};

export function listingStatusLabel(status: string): string {
  return LISTING_STATUS[status] ?? status.replace(/_/g, ' ');
}

/** Only a published listing has a public page; anything else would 404. */
export function isListingPublic(status: string): boolean {
  return status === 'published';
}
