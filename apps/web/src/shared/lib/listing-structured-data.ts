import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';

/**
 * schema.org structured data for a published listing, as a React Router meta
 * descriptor.
 *
 * Only public, already-rendered facts go in: no phone, poster name or id, street
 * address or unit. React Router writes it as `application/ld+json` and escapes
 * `<`, `>`, `&`, U+2028 and U+2029, so a title containing `</script>` stays data.
 *
 * Shape: a RealEstateListing (WebPage) whose mainEntity is the offer for the
 * property; RealEstateListing itself has no price or room properties.
 */
const APARTMENT_TYPES = new Set(['apartment', 'serviced_apartment', 'penthouse', 'builder_floor', 'duplex']);
const HOUSE_TYPES = new Set(['villa', 'independent_house', 'farmhouse']);
const RESIDENTIAL_TYPES = new Set([...APARTMENT_TYPES, ...HOUSE_TYPES, 'other_residential']);

function placeType(propertyType: string): string {
  if (APARTMENT_TYPES.has(propertyType)) return 'Apartment';
  if (HOUSE_TYPES.has(propertyType)) return 'House';
  if (RESIDENTIAL_TYPES.has(propertyType)) return 'Accommodation';
  return 'Place';
}

function absolute(url: string, base: string): string {
  return new URL(url, base).toString();
}

function images(listing: PublicListing, base: string): string[] {
  const photos = (listing.photos ?? []).filter((photo) => photo.kind === 'photo').map((photo) => photo.url);
  const urls = photos.length > 0 ? photos : listing.coverImageUrl ? [listing.coverImageUrl] : [];
  return urls.map((url) => absolute(url, base));
}

/** Paise to rupees; paise are integers, rupees may carry two decimals. */
const rupees = (paise: number): number => paise / 100;

export function listingStructuredData(listing: PublicListing, canonicalUrl: string, description: string) {
  if (!listing.isAvailable || !listing.publishedAt) return null;

  const area = listedAreaSqft(listing);
  const isResidential = RESIDENTIAL_TYPES.has(listing.propertyType);

  const place = {
    '@type': placeType(listing.propertyType),
    address: {
      '@type': 'PostalAddress',
      addressLocality: `${listing.localityPublic}, ${listing.city}`,
      addressRegion: listing.state,
      ...(listing.pincode ? { postalCode: listing.pincode } : {}),
      addressCountry: 'IN',
    },
    ...(area ? { floorSize: { '@type': 'QuantitativeValue', value: area, unitCode: 'FTK' } } : {}),
    ...(isResidential && listing.bedrooms ? { numberOfBedrooms: listing.bedrooms } : {}),
    ...(isResidential && listing.bathrooms ? { numberOfBathroomsTotal: listing.bathrooms } : {}),
  };

  const paise = listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;
  const hasPrice = !!paise && paise > 0 && listing.priceDisplay !== 'call_for_price';

  const mainEntity = hasPrice
    ? {
        '@type': 'Offer',
        price: rupees(paise),
        priceCurrency: 'INR',
        ...(listing.purpose === 'rent'
          ? {
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                price: rupees(paise),
                priceCurrency: 'INR',
                unitCode: 'MON',
              },
            }
          : {}),
        itemOffered: place,
      }
    : place;

  const photos = images(listing, canonicalUrl);

  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: listing.title,
    description,
    url: canonicalUrl,
    datePosted: listing.publishedAt,
    ...(photos.length > 0 ? { image: photos } : {}),
    mainEntity,
  };
}

export function listingMeta(listing: PublicListing, canonicalUrl: string, description: string) {
  const data = listingStructuredData(listing, canonicalUrl, description);
  return data ? [{ 'script:ld+json': data }] : [];
}
