import type { PublicListing, PublicProvider, Sku } from '@buybuild/contracts/types';
import type { FeaturedMaterial, FeaturedProperty, FeaturedService } from './types';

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
    areaSqft: listing.builtUpAreaSqft ?? null,
    propertyType: listing.purpose === 'rent' ? 'Rent' : 'Buy',
    isVerified: listing.isVerified,
    // Locked until the person asks and the server agrees to spend one of their
    // monthly reveals. `id` is the listing code because that is what the reveal
    // endpoint is addressed by.
    contactState: { status: 'locked' },
    ownerName: listing.isVerified ? 'Verified lister' : 'Property lister',
    imageUrl: listing.coverImageUrl ?? undefined,
  };
}

/** "contractors" is a database enum, not something to show a person. */
const CATEGORY_LABEL: Record<PublicProvider['category'], string> = {
  architects: 'Architect',
  plumbers: 'Plumber',
  electricians: 'Electrician',
  contractors: 'Contractor',
};

export function toFeaturedService(provider: PublicProvider): FeaturedService {
  return {
    id: provider.listingCode,
    name: provider.businessName,
    category: CATEGORY_LABEL[provider.category],
    locality: provider.locality,
    city: provider.city,
    // The card divides sum by count to get an average, so a provider nobody has
    // rated must report zero of both and be rendered as unrated, not 0.0 stars.
    ratingSum: (provider.averageRating ?? 0) * provider.ratingCount,
    ratingCount: provider.ratingCount,
    experienceYears: provider.experienceYears,
    isVerified: provider.isVerified,
    contactState: { status: 'locked' },
    ownerName: provider.businessName,
  };
}
