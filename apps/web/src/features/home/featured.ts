import type { PublicListing, Sku } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import type { FeaturedMaterial, FeaturedProperty } from './types';

/**
 * What the homepage shows, taken from what is actually on the platform.
 *
 * It used to show three invented properties, three invented materials and
 * three invented services while real sellers' listings sat in the database
 * unshown — so a seller who listed got no front-page exposure, and a visitor
 * browsed inventory that did not exist.
 *
 * Nothing here is picked by hand: the search endpoints already return only
 * approved listings and active SKUs, newest first.
 */
export const FEATURED_COUNT = 3;

/**
 * A missing photo is left missing rather than filled with a stock image.
 *
 * Only for products that have a seller. An enquiry-only row has no price, and
 * the caller filters those out rather than this inventing a zero.
 */
export function toFeaturedMaterial(sku: Sku): FeaturedMaterial {
  const pricePaise = sku.pricePaise ?? 0;

  return {
    id: sku.id,
    name: sku.name,
    specification: sku.specification ?? sku.brand ?? '',
    pricePaise,
    unit: sku.unit,
    isVerified: true,
    isSale: sku.mrpPaise != null && sku.mrpPaise > pricePaise,
    imageUrl: sku.imageUrl ?? undefined,
  };
}

export function toFeaturedProperty(listing: PublicListing): FeaturedProperty {
  return {
    id: listing.listingCode,
    title: listing.title,
    locality: listing.localityPublic,
    city: listing.city,
    // Whichever price this listing actually has. A sale listing has no rent and
    // a rental has no sale price; showing zero for the missing one would read
    // as free.
    pricePaise: listing.salePricePaise ?? listing.monthlyRentPaise ?? null,
    bedrooms: listing.bedrooms,
    areaSqft: listedAreaSqft(listing),
    propertyType: listing.purpose === 'rent' ? 'Rent' : 'Buy',
    isVerified: listing.isVerified,
    imageUrl: listing.coverImageUrl ?? undefined,
    badge: listing.purpose === 'rent' ? 'For rent' : 'For sale',
    // Contact is on the listing's own page, behind sign-in and the monthly
    // allowance — not on a card in a carousel.
    href: `/properties/${encodeURIComponent(listing.listingCode)}`,
  };
}
