import { describe, expect, test } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { clockLabel, mealsLabel, pgSummary } from '../listing-facts';
import {
  EMPTY_DRAFT,
  newPgRoom,
  stepErrors,
  suggestedTitle,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { listingQueryFromParams } from '../../../shared/lib/property-filters';

const PG: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  category: 'pg',
  propertyType: 'pg',
  purpose: 'rent',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  pgName: 'Sri Sai Ladies PG',
  pgFor: 'women',
  meals: ['breakfast', 'dinner'],
  pgRooms: [
    { ...newPgRoom('1'), rent: '9,000', hasAttachedBath: true },
    { ...newPgRoom('2'), rent: '6500', beds: '3' },
  ],
  title: 'Sri Sai Ladies PG for women in Vidyanagar',
  isOwner: true,
};

describe('posting a PG', () => {
  test('a filled-in PG has nothing missing, and needs no single price or area', () => {
    for (const step of ['basics', 'location', 'details', 'pricing', 'photos', 'amenities'] as const) {
      expect(stepErrors(step, PG)).toEqual({});
    }
  });

  test('a PG says who it is for and has priced rooms, each kind once', () => {
    expect(stepErrors('details', { ...PG, pgFor: '' }).pgFor).toMatch(/men, women or anyone/);
    expect(stepErrors('details', { ...PG, pgRooms: [] }).pgRooms).toMatch(/at least one/);
    expect(
      stepErrors('details', { ...PG, pgRooms: [{ ...newPgRoom('2'), rent: '' }] }).pgRooms,
    ).toMatch(/rent per bed/);
    const twin = { ...newPgRoom('2'), rent: '6500' };
    expect(stepErrors('details', { ...PG, pgRooms: [twin, { ...twin, id: 'x' }] }).pgRooms).toMatch(
      /appears once/,
    );
  });

  test('it is sent per bed, with no home fields, at its cheapest bed', () => {
    const request = toListingRequest(toFields({ ...PG, bedrooms: '2', area: '1000' }));
    expect(request).toMatchObject({
      propertyType: 'pg',
      purpose: 'rent',
      monthlyRentPaise: 6_500_00,
      pgFor: 'women',
      meals: ['breakfast', 'dinner'],
      pgName: 'Sri Sai Ladies PG',
      pgRoomOptions: [
        {
          sharing: 1,
          rentPaise: 9_000_00,
          hasAttachedBath: true,
          hasAc: false,
          bedsAvailable: null,
        },
        { sharing: 2, rentPaise: 6_500_00, hasAttachedBath: false, hasAc: false, bedsAvailable: 3 },
      ],
    });
    expect(request.bedrooms).toBeUndefined();
    expect(request.builtUpAreaSqft).toBeUndefined();
  });

  test('nothing but a PG sends PG details', () => {
    const flat = toListingRequest(
      toFields({ ...PG, category: 'residential', propertyType: 'apartment', price: '15000' }),
    );
    expect(flat.pgFor).toBeUndefined();
    expect(flat.pgRoomOptions).toBeUndefined();
  });

  test('the suggested title names the PG and who it is for', () => {
    expect(suggestedTitle(PG)).toBe('Sri Sai Ladies PG for women in Vidyanagar');
    expect(suggestedTitle({ ...PG, pgName: '', pgFor: 'anyone' })).toBe('PG in Vidyanagar');
  });
});

describe('finding a PG', () => {
  const now = new Date(2026, 10, 12);

  test('the PG tab searches PGs at rent prices, with its own filters', () => {
    const query = listingQueryFromParams(
      new URLSearchParams('tab=pg&pgfor=women&food=1&sharing=2,1,9&bhk=2&parking=two_wheeler'),
      'Dharwad',
      now,
    );
    expect(query).toMatchObject({
      purpose: 'rent',
      propertyType: 'pg',
      pgFor: 'women',
      food: 'true',
      sharing: '2,1',
    });
    expect(query.bedrooms).toBeUndefined();
    expect(query.parking).toBeUndefined();
  });

  test('the Rent tab leaves PGs out, and PG filters do nothing there', () => {
    const query = listingQueryFromParams(new URLSearchParams('tab=rent&pgfor=men'), 'Dharwad', now);
    expect(query.propertyType?.split(',')).not.toContain('pg');
    expect(query.propertyType?.split(',')).toContain('apartment');
    expect(query.pgFor).toBeUndefined();
  });
});

describe('showing a PG', () => {
  test('the card line names the cheapest room, who it is for and the food', () => {
    const listing = {
      propertyType: 'pg',
      pgFor: 'women',
      meals: ['dinner'],
      pgRoomOptions: [
        { sharing: 1, rentPaise: 9_000_00 },
        { sharing: 3, rentPaise: 5_000_00 },
      ],
    } as PublicListing;
    expect(pgSummary(listing)).toBe('Triple sharing · Women · Food included');
    expect(pgSummary({ ...listing, propertyType: 'apartment' })).toBeNull();
  });

  test('meals and gate time read as words', () => {
    expect(mealsLabel([])).toBe('No food');
    expect(mealsLabel(['breakfast', 'dinner'])).toBe('Breakfast and dinner');
    expect(mealsLabel(['breakfast', 'lunch', 'dinner'])).toBe('All meals');
    expect(clockLabel('22:30')).toBe('10:30 pm');
    expect(clockLabel('00:05')).toBe('12:05 am');
  });
});
