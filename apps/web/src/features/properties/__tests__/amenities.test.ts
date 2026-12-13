import { describe, expect, test } from 'vitest';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import {
  amenitiesFor,
  amenityGroups,
  amenityOptions,
  amenityQuestions,
  powerBackupOf,
  withPowerBackup,
  AMENITIES,
} from '@buybuild/utils/listing-form/amenities';
import { EMPTY_DRAFT, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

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
    expect(keys('pg')).toContain('ro_water');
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
    expect(amenitiesFor('commercial_office', ['conference_room', 'swimming_pool', 'cafeteria'])).toEqual([
      'conference_room',
      'cafeteria',
    ]);
  });
});

const ALL_TYPES = [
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
] as const;

describe('the step\'s groups (onboarding PR 5a)', () => {
  const groupKeys = (type: (typeof ALL_TYPES)[number]) =>
    Object.fromEntries(amenityGroups(type).map((group) => [group.name, group.options.map((option) => option.value)]));

  test('each kind gets its own options, in fieldsets', () => {
    expect(groupKeys('apartment')).toMatchObject({
      amenities: expect.arrayContaining(['fire_safety', 'shopping_centre', 'sewage_treatment', 'sports_facility', 'community_hall', 'garden']),
      features: expect.arrayContaining(['recently_renovated', 'vaastu_compliant', 'false_ceiling', 'servant_entry', 'private_garden', 'corner_property']),
    });
    expect(groupKeys('villa').features).not.toContain('private_garden');
    expect(groupKeys('pg').features).toBeUndefined();
    expect(groupKeys('pg').amenities).toContain('corner_property');
    expect(groupKeys('commercial_office').amenities).toEqual(
      expect.arrayContaining(['ups', 'dg_backup', 'oxygen_duct', 'fire_sensors', 'security_personnel', 'water_storage', 'vaastu_compliant', 'cafeteria']),
    );
    expect(groupKeys('commercial_shop').amenities).toEqual(
      expect.arrayContaining(['water_storage', 'internet', 'vaastu_compliant', 'security_personnel', 'cctv', 'dg_backup', 'cafeteria']),
    );
    expect(groupKeys('commercial_shop').nearby).toHaveLength(8);
    expect(groupKeys('plot').amenities).toEqual(expect.arrayContaining(['internal_roads', 'security']));
    expect(amenityGroups('plot').map((group) => group.legend)).toEqual(['Features']);
    expect(amenityGroups('apartment').map((group) => group.legend)).toEqual(['Amenities', 'Property features']);
    expect(amenityGroups('commercial_shop').map((group) => group.legend)).toEqual(['Amenities', 'Nearby']);
  });

  test('a tick a newer question asks is not offered, but still reads on an old listing', () => {
    const replaced = {
      villa: ['servant_room', 'power_backup'],
      commercial_office: ['pantry', 'private_washroom', 'lift', 'power_backup', 'fire_noc'],
      commercial_shop: ['main_road_facing', 'washroom', 'power_backup'],
      plot: ['electricity', 'water_connection'],
      agricultural: ['electricity'],
      pg: ['laundry', 'housekeeping', 'power_backup'],
    } as const;
    for (const [type, gone] of Object.entries(replaced)) {
      for (const key of gone) {
        expect(keys(type as keyof typeof replaced), `${type} ${key}`).not.toContain(key);
        expect(AMENITIES[key]?.label, key).toBeDefined();
      }
    }
    // Still asked where no other question covers it.
    expect(keys('apartment')).toContain('lift');
    expect(keys('warehouse')).toContain('water_connection');
  });

  test('at most 40 keys a kind, each once, snake_case and short', () => {
    for (const type of ALL_TYPES) {
      const offered = [...keys(type), ...(amenityQuestions(type, 'sale').powerBackup ? ['power_backup_partial', 'power_backup_full'] : [])];
      expect(offered.length, type).toBeLessThanOrEqual(40);
      expect(new Set(offered).size, type).toBe(offered.length);
      for (const key of offered) {
        expect(key, key).toMatch(/^[a-z][a-z0-9_]*$/);
        expect(key.length).toBeLessThanOrEqual(60);
        expect(AMENITIES[key], key).toBeDefined();
      }
    }
  });

  test('every group\'s ticks are kept, and an old plain power backup too, where the level is asked', () => {
    expect(amenitiesFor('apartment', ['gym', 'false_ceiling', 'power_backup', 'power_backup_full', 'loading_dock'])).toEqual([
      'gym',
      'false_ceiling',
      'power_backup',
      'power_backup_full',
    ]);
    expect(amenitiesFor('commercial_shop', ['near_metro', 'cafeteria', 'power_backup_partial'])).toEqual([
      'near_metro',
      'cafeteria',
      'power_backup_partial',
    ]);
    expect(amenitiesFor('warehouse', ['power_backup', 'power_backup_full', 'cctv'])).toEqual(['cctv']);
  });

  test('picking a power backup level replaces any earlier one, the old plain tick included', () => {
    expect(powerBackupOf(['gym', 'power_backup'])).toBe('');
    expect(withPowerBackup(['gym', 'power_backup'], 'full')).toEqual(['gym', 'power_backup_full']);
    expect(powerBackupOf(['power_backup_full'])).toBe('full');
    expect(withPowerBackup(['power_backup_full', 'gym'], 'partial')).toEqual(['gym', 'power_backup_partial']);
    expect(withPowerBackup(['power_backup_partial', 'power_backup', 'gym'], 'none')).toEqual(['gym']);
  });

  test('other rooms are asked of homes, houses and farmhouses; views of homes and houses', () => {
    expect(amenityQuestions('apartment', 'rent')).toMatchObject({ otherRooms: true, overlooking: true, powerBackup: true });
    expect(amenityQuestions('villa', 'sale')).toMatchObject({ otherRooms: true, overlooking: true });
    expect(amenityQuestions('farmhouse', 'sale')).toMatchObject({ otherRooms: true, overlooking: false, powerBackup: false });
    for (const type of ['pg', 'commercial_office', 'commercial_shop', 'plot', 'agricultural', 'warehouse'] as const) {
      expect(amenityQuestions(type, 'rent'), type).toMatchObject({ otherRooms: false, overlooking: false });
    }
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

  test('land is asked its facing and water supply, not a building age; nothing is a rule on a sale', () => {
    expect(amenityQuestions('plot', 'sale')).toMatchObject({
      facing: true,
      age: false,
      water: true,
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
    amenities: ['swimming_pool', 'glass_front'],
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
    expect(request.amenities).toEqual(['glass_front']);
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
