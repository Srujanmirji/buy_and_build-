import { describe, expect, test } from 'vitest';
import { toListingRequest } from '../../../shared/lib/listing-request';
import { amenitiesFor, amenityOptions, amenityQuestions, AMENITIES } from '../amenities';
import { EMPTY_DRAFT, toFields, type OwnerListingDraft } from '../post-property';

const keys = (type: Parameters<typeof amenityOptions>[0]) =>
  amenityOptions(type).map((option) => option.value);

describe('amenities by kind of property', () => {
  test('an office is not offered a play area, and a flat is not offered a loading dock', () => {
    expect(keys('commercial_office')).toContain('conference_room');
    expect(keys('commercial_office')).not.toContain('children_play_area');
    expect(keys('apartment')).toContain('club_house');
    expect(keys('apartment')).not.toContain('loading_dock');
    expect(keys('warehouse')).toEqual(keys('industrial'));
    expect(keys('plot')).toContain('corner_plot');
    expect(keys('agricultural')).toContain('irrigation');
    expect(keys('pg')).toContain('laundry');
    expect(keys('')).toEqual([]);
  });

  test('every offered amenity has words and an icon for the listing page', () => {
    for (const type of [
      'apartment',
      'villa',
      'farmhouse',
      'commercial_office',
      'commercial_shop',
      'warehouse',
      'hospitality',
      'plot',
      'agricultural',
      'pg',
    ] as const) {
      for (const key of keys(type)) expect(AMENITIES[key], key).toBeDefined();
    }
  });

  test('ticks from another kind are dropped', () => {
    expect(amenitiesFor('commercial_office', ['lift', 'swimming_pool', 'pantry'])).toEqual([
      'lift',
      'pantry',
    ]);
  });
});

describe('rules by kind of property', () => {
  test('a rented flat gets house rules; a rented shop gets only rental terms', () => {
    expect(amenityQuestions('apartment', 'rent')).toMatchObject({
      homeRules: true,
      nonVeg: true,
      maintenance: true,
      lockIn: true,
      notice: true,
    });
    expect(amenityQuestions('commercial_shop', 'rent')).toMatchObject({
      homeRules: false,
      nonVeg: false,
      maintenance: true,
      lockIn: true,
    });
    expect(amenityQuestions('warehouse', 'rent')).toMatchObject({
      homeRules: false,
      nonVeg: false,
      maintenance: false,
      lockIn: true,
    });
  });

  test('a PG has its own rules, without tenant types, pets or lock-in', () => {
    expect(amenityQuestions('pg', 'rent')).toMatchObject({
      pgRules: true,
      homeRules: false,
      nonVeg: true,
      lockIn: false,
      notice: true,
      facing: false,
    });
  });

  test('land is asked its facing, not a building age or water supply; nothing is a rule on a sale', () => {
    expect(amenityQuestions('plot', 'sale')).toMatchObject({
      facing: true,
      age: false,
      water: false,
      gated: false,
      notice: false,
    });
    expect(amenityQuestions('villa', 'sale')).toMatchObject({
      homeRules: false,
      nonVeg: false,
      lockIn: false,
    });
  });
});

describe('what is sent', () => {
  const answered: OwnerListingDraft = {
    ...EMPTY_DRAFT,
  role: 'owner' as const,
    purpose: 'rent',
    category: 'commercial',
    propertyType: 'commercial_shop',
    title: 'Shop on Station Road',
    locality: 'Station Road',
    city: 'Dharwad',
    state: 'Karnataka',
    pincode: '580001',
    price: '25000',
    area: '400',
    // Answers left over from when the owner first picked "Flat".
    amenities: ['swimming_pool', 'main_road_facing'],
    tenants: ['family'],
    nonVeg: 'yes',
    pets: 'no',
    gatedSecurity: 'yes',
    waterSupply: 'borewell',
    lockInMonths: '11',
    isOwner: true,
  };

  test('a shop sends only what a shop is asked', () => {
    const request = toListingRequest(toFields(answered));
    expect(request.amenities).toEqual(['main_road_facing']);
    expect(request.preferredTenants).toBeUndefined();
    expect(request.nonVegAllowed).toBeUndefined();
    expect(request.petsAllowed).toBeUndefined();
    expect(request.hasGatedSecurity).toBeUndefined();
    expect(request.waterSupply).toBeUndefined();
    expect(request.lockInMonths).toBe(11);
  });

  test('the same answers on a flat are all sent', () => {
    const request = toListingRequest(
      toFields({
        ...answered,
        category: 'residential',
        propertyType: 'apartment',
        bedrooms: '2',
        amenities: ['swimming_pool'],
      }),
    );
    expect(request.amenities).toEqual(['swimming_pool']);
    expect(request.preferredTenants).toEqual(['family']);
    expect(request.nonVegAllowed).toBe(true);
    expect(request.hasGatedSecurity).toBe(true);
  });
});
