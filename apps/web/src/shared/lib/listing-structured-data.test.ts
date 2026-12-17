import { describe, expect, it } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { listingMeta, listingStructuredData } from './listing-structured-data';

const URL_ = 'https://buynbuild.app/properties/PROP-2026-000001';

function listing(overrides: Partial<PublicListing> = {}): PublicListing {
  return {
    id: 'secret-internal-id',
    listingCode: 'PROP-2026-000001',
    isAvailable: true,
    title: '3 BHK in Vidyanagar',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    pincode: '580021',
    bedrooms: 3,
    bathrooms: 2,
    builtUpAreaSqft: 1450,
    salePricePaise: 8_550_000_00,
    coverImageUrl: '/media/cover.jpg',
    publishedAt: '2026-12-01T10:00:00.000Z',
    isVerified: true,
    sellerName: 'Ramesh K.',
    ...overrides,
  } as PublicListing;
}

type Loose = { [key: string]: Loose };

const raw = (l: PublicListing) => listingStructuredData(l, URL_, 'A summary.');
const build = (l: PublicListing) => JSON.parse(JSON.stringify(raw(l))) as Loose;

describe('listingStructuredData', () => {
  it('describes a sale listing with the price in rupees', () => {
    const data = build(listing());

    expect(data['@type']).toBe('RealEstateListing');
    expect(data.url).toBe(URL_);
    expect(data.datePosted).toBe('2026-12-01T10:00:00.000Z');
    expect(data.image).toEqual(['https://buynbuild.app/media/cover.jpg']);
    expect(data.mainEntity['@type']).toBe('Offer');
    expect(data.mainEntity.price).toBe(8_550_000);
    expect(data.mainEntity.priceCurrency).toBe('INR');
    expect(data.mainEntity.priceSpecification).toBeUndefined();
    expect(data.mainEntity.itemOffered['@type']).toBe('Apartment');
    expect(data.mainEntity.itemOffered.numberOfBedrooms).toBe(3);
    expect(data.mainEntity.itemOffered.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Vidyanagar, Hubballi',
      addressRegion: 'Karnataka',
      postalCode: '580021',
      addressCountry: 'IN',
    });
  });

  it('prices a rental per month', () => {
    const data = build(
      listing({ purpose: 'rent', salePricePaise: null, monthlyRentPaise: 2_500_000 }),
    );

    expect(data.mainEntity.price).toBe(25_000);
    expect(data.mainEntity.priceSpecification.unitCode).toBe('MON');
  });

  it('leaves the offer out when there is no price or the poster asks for a call', () => {
    for (const l of [listing({ salePricePaise: null }), listing({ priceDisplay: 'call_for_price' })]) {
      const data = build(l);
      expect(data.mainEntity['@type']).toBe('Apartment');
      expect(JSON.stringify(data)).not.toContain('priceCurrency');
    }
  });

  it('keeps room counts off non-residential property', () => {
    const data = build(listing({ propertyType: 'commercial_shop' }));
    expect(data.mainEntity.itemOffered['@type']).toBe('Place');
    expect(data.mainEntity.itemOffered.numberOfBedrooms).toBeUndefined();
  });

  it('carries no private field', () => {
    const json = JSON.stringify(
      raw(
        listing({
          description: 'Call 9876543210',
          landmark: 'Opposite Flat 4B',
          towerName: 'Tower A',
          latitude: 15.36,
          longitude: 75.12,
        }),
      ),
    );

    for (const leaked of ['Ramesh', 'secret-internal-id', '9876543210', 'Flat 4B', 'Tower A', '15.36', 'phone']) {
      expect(json).not.toContain(leaked);
    }
  });

  it('is absent for a listing that is not published', () => {
    expect(raw(listing({ isAvailable: false }))).toBeNull();
    expect(raw(listing({ publishedAt: null }))).toBeNull();
    expect(listingMeta(listing({ isAvailable: false }), URL_, 'x')).toEqual([]);
  });

  it('a hostile title stays inside the string value', () => {
    const [descriptor] = listingMeta(listing({ title: '</script><script>alert(1)</script>' }), URL_, 'x');
    const data = descriptor?.['script:ld+json'] as unknown as { name: string };
    expect(data.name).toBe('</script><script>alert(1)</script>');
  });
});
