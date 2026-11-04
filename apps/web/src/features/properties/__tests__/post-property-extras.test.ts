import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, propertyScore, ratePerSqft, stepErrors, toFields, type OwnerListingDraft } from '../post-property';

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
  });

  it('sends "price negotiable" only when ticked', () => {
    expect(toFields({ ...home, isNegotiable: true }).isPriceNegotiable).toBe(true);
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
  });
});
