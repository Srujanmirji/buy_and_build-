import { describe, expect, test } from 'vitest';
import type { OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { toListingRequest } from '../../../shared/lib/listing-request';
import { amenityOptions } from '../amenities';
import { draftKey, fromOwnedListing, startRequest, toDraftPatch } from '../post-draft';
import { EMPTY_DRAFT, newPgRoom, toFields, type OwnerListingDraft } from '../post-property';

/**
 * A server draft must come back as the same listing on any device. Each kind
 * of property is sent, read back the way the server returns it, and sent
 * again: the two requests must match. A field added to the form later without
 * its way back fails here.
 */
const BASE: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  subLocality: 'Shirur Park',
  projectName: 'Prestige Lakeside',
  towerName: 'Tower B',
  landmark: 'Near the lake',
  directions: 'Second left after the bus stop',
  unitNoPrivate: 'B-404',
  exactAddressPrivate: '12, 4th Cross',
  latitude: '15.4589',
  longitude: '75.0078',
  title: 'A listing worth reading',
  description: 'Light, quiet, close to the bus stop.',
};

const SAMPLES: Record<string, OwnerListingDraft> = {
  'a flat for sale': {
    ...BASE,
    purpose: 'sale',
    propertyType: 'apartment',
    transactionType: 'resale',
    price: '6500000',
    isNegotiable: true,
    bedrooms: '3',
    bathrooms: '2',
    balconies: '1',
    area: '1400',
    superBuiltUpArea: '1650',
    carpetArea: '1100',
    floor: '4',
    totalFloors: '9',
    facing: 'east',
    ageYears: '5',
    furnishing: 'semi_furnished',
    furnishingItems: { fan: 4, light: 6 },
    parking: 'four_wheeler',
    possession: 'ready',
    ownershipType: 'freehold',
    bookingAmount: '100000',
    annualDues: '24000',
    maintenance: '3000',
    amenities: amenityOptions('apartment').slice(0, 2).map((option) => option.value),
  },
  'a house to rent, shared, with house rules': {
    ...BASE,
    role: 'agent',
    agentMandate: 'exclusive_agent',
    purpose: 'rent',
    propertyType: 'independent_house',
    occupancy: 'sharing',
    price: '18000',
    bedrooms: '2',
    area: '1200',
    deposit: '50000',
    maintenanceIncluded: 'none',
    availableFrom: '2027-01-01',
    tenants: ['family', 'company'],
    nonVeg: 'yes',
    pets: 'no',
    waterSupply: 'both',
    gatedSecurity: 'yes',
    lockInMonths: '6',
    noticeMonths: '1',
  },
  'a PG': {
    ...BASE,
    purpose: 'rent',
    category: 'pg',
    propertyType: 'pg',
    pgName: 'Sunrise PG',
    pgFor: 'women',
    pgSuitableFor: ['students'],
    meals: ['breakfast', 'dinner'],
    gateClosesAt: '22:00',
    guests: 'no',
    deposit: '10000',
    pgRooms: [
      { ...newPgRoom('2'), rent: '8000', hasAc: true, beds: '3' },
      { ...newPgRoom('1'), rent: '12000', hasAttachedBath: true },
    ],
  },
  'a plot for sale': {
    ...BASE,
    role: 'builder',
    purpose: 'sale',
    category: 'plot',
    propertyType: 'plot',
    propertySubtype: 'commercial',
    price: '2500000',
    area: '2400',
  },
  'a shop to rent': {
    ...BASE,
    purpose: 'rent',
    category: 'commercial',
    propertyType: 'commercial_shop',
    propertySubtype: 'showroom',
    locatedIn: 'high_street',
    price: '40000',
    area: '600',
    isAllInclusive: true,
  },
};

/** The request read back the way the server returns it: every field on the listing, the private ones beside it. */
function asOwned(draft: OwnerListingDraft): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, ...shown } = sent;
  return {
    listing: {
      ...shown,
      id: 'listing-1',
      listingCode: 'PROP-2026-000001',
      isVerified: false,
      isAvailable: false,
      publishedAt: null,
    } as PublicListing,
    status: 'draft',
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
  };
}

describe('a server draft comes back as the same listing', () => {
  for (const [name, draft] of Object.entries(SAMPLES)) {
    test(name, () => {
      const back = fromOwnedListing(asOwned(draft));

      expect(toListingRequest(toFields(back))).toEqual(toListingRequest(toFields(draft)));
      expect(back.serverId).toBe('listing-1');
      expect(back.serverKey).toBe(draftKey(draft));
      expect(back.isOwner).toBe(false);
    });
  }
});

describe('what a draft sends', () => {
  test('the first step starts it with what the server keeps for life', () => {
    expect(startRequest({ ...SAMPLES['a plot for sale']! })).toEqual({
      purpose: 'sale',
      propertyType: 'plot',
      relationship: 'developer_rep',
      city: 'Dharwad',
      state: 'Karnataka',
    });
  });

  test('each step saves what is said so far, never the fixed fields or a half-typed title', () => {
    const patch = toDraftPatch({
      ...SAMPLES['a PG']!,
      title: 'ab',
      pgRooms: [{ ...newPgRoom('2'), rent: '' }, { ...newPgRoom('1'), rent: '9000' }],
    });

    expect(patch).not.toHaveProperty('purpose');
    expect(patch).not.toHaveProperty('relationship');
    expect(patch).not.toHaveProperty('title');
    expect(patch.pgRoomOptions).toEqual([expect.objectContaining({ sharing: 1, rentPaise: 9_000_00 })]);
  });

  test('a draft with nothing past the first step sends no blank text', () => {
    const patch = toDraftPatch({ ...EMPTY_DRAFT, role: 'owner', propertyType: 'apartment' });

    expect(patch).not.toHaveProperty('localityPublic');
    expect(patch).not.toHaveProperty('city');
    expect(patch).not.toHaveProperty('title');
  });
});
