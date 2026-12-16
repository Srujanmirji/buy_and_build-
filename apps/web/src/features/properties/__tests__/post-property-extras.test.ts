import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, propertyScore, ratePerSqft, stepErrors, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

const home: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  purpose: 'sale',
  category: 'residential',
  propertyType: 'apartment',
  bedrooms: '2',
  price: '45,00,000',
  area: '1,000',
};

describe('post form extras', () => {
  it('works out the sale price per sq ft once price and area are both given', () => {
    expect(ratePerSqft(home)).toBe(4500);
    expect(ratePerSqft({ ...home, area: '' })).toBeNull();
    expect(ratePerSqft({ ...home, purpose: 'rent' })).toBeNull();
    // Carpet-only: the one area given stands in for built-up.
    expect(ratePerSqft({ ...home, area: '', carpetArea: '900' })).toBe(5000);
  });

  it('sends "price negotiable" only when said: a rental ticks it, a sale shows its price as negotiable', () => {
    const rental = { ...home, purpose: 'rent' as const };
    expect(toFields({ ...rental, isNegotiable: true }).isPriceNegotiable).toBe(true);
    expect(toFields(rental).isPriceNegotiable).toBeUndefined();
    expect(toFields({ ...home, priceDisplay: 'negotiable' }).isPriceNegotiable).toBe(true);
    expect(toFields({ ...home, isNegotiable: true }).isPriceNegotiable).toBeUndefined();
    expect(toFields(home).isPriceNegotiable).toBeUndefined();
  });

  it('asks a fully furnished home for three items and a semi-furnished one for one', () => {
    expect(stepErrors('details', { ...home, furnishing: 'fully_furnished', furnishingItems: { fan: 2, ac: 1 } }).furnishingItems).toMatch(
      /three/,
    );
    expect(
      stepErrors('details', { ...home, furnishing: 'fully_furnished', furnishingItems: { fan: 2, ac: 1, bed: 1 } }).furnishingItems,
    ).toBeUndefined();
    expect(stepErrors('details', { ...home, furnishing: 'semi_furnished' }).furnishingItems).toMatch(/at least one/);
    expect(stepErrors('details', { ...home, furnishing: 'unfurnished' }).furnishingItems).toBeUndefined();
  });

  it('scores an empty draft at zero and grows with detail, up to 100', () => {
    expect(propertyScore(EMPTY_DRAFT)).toBe(0);
    const basic = propertyScore(home);
    expect(basic).toBeGreaterThan(0);
    expect(propertyScore({ ...home, description: 'Bright corner flat with a park view and two balconies facing east.' })).toBeGreaterThan(basic);
    expect(basic).toBeLessThanOrEqual(100);
    expect(propertyScore({ ...home, area: '', carpetArea: '1,000' })).toBe(basic);
  });
});

describe('post form: kinds, areas and sale charges', () => {
  it('converts any area unit to whole square feet', async () => {
    const { inSqft } = await import('@buybuild/utils/listing-form/post-property');
    expect(inSqft('1,200', 'sqft')).toBe(1200);
    expect(inSqft('200', 'sqyd')).toBe(1800);
    expect(inSqft('100', 'sqm')).toBe(1076);
    expect(inSqft('1.5', 'acre')).toBe(65340);
    expect(inSqft('', 'acre')).toBeUndefined();
    expect(inSqft('0', 'sqft')).toBeUndefined();
  });

  it('sends areas in sq ft and the sale-only charges only for a sale', () => {
    const office: OwnerListingDraft = {
      ...home,
      category: 'commercial',
      propertyType: 'commercial_office',
      propertySubtype: 'bare_shell',
      area: '100',
      superBuiltUpArea: '120',
      areaUnit: 'sqm',
      bookingAmount: '1,00,000',
      annualDues: '24,000',
      isAllInclusive: true,
    };
    const fields = toFields(office);
    expect(fields.builtUpAreaSqft).toBe(1076);
    expect(fields.superBuiltUpAreaSqft).toBe(1292);
    expect(fields.propertySubtype).toBe('bare_shell');
    expect(fields.bookingAmountPaise).toBe(1_00_000_00);
    expect(fields.isAllInclusivePrice).toBe(true);
    expect(toFields({ ...office, purpose: 'rent' }).bookingAmountPaise).toBeUndefined();
  });

  it('names a sub-type in words on the listing page', async () => {
    const { subtypeLabel } = await import('../listing-facts');
    expect(subtypeLabel('commercial_office', 'bare_shell')).toBe('Bare shell office space');
    expect(subtypeLabel('apartment', 'bare_shell')).toBeNull();
  });
});
