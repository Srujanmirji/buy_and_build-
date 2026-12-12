import { describe, expect, test } from 'vitest';
import type { OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { zSubmitListingRequest, zUpdateListingRequest } from '@buybuild/contracts/schemas';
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
    priceDisplay: 'negotiable',
    priceIncludes: ['car_parking', 'plc'],
    expectedRental: '22000',
    membershipCharge: '50000',
    noBrokerResponses: true,
    bedrooms: '3',
    bedroomSizes: [
      { length: '12', breadth: '10' },
      { length: '11', breadth: '' },
      { length: '10', breadth: '10' },
    ],
    kitchenType: 'modular',
    flooring: ['vitrified_tiles', 'wooden'],
    coveredParking: '1',
    openParking: '0',
    openSides: '2',
    roadWidth: '9',
    roadWidthUnit: 'm',
    currentCondition: 'rented',
    isUnderLoan: 'yes',
    hasSimilarUnits: true,
    availableFrom: '2027-03-01',
    bathrooms: '2',
    balconies: '1',
    // Typed in sq m: it comes back in sq m, as the same sq ft.
    areaUnit: 'sqm',
    area: '130',
    superBuiltUpArea: '153.3',
    carpetArea: '102',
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
  'a flat being built, for sale': {
    ...BASE,
    role: 'owner',
    purpose: 'sale',
    category: 'residential',
    propertyType: 'apartment',
    price: '85,00,000',
    bedrooms: '3',
    area: '1450',
    possession: 'under_construction',
    reraNumber: 'PRM/KA/RERA/1251',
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
    isNegotiable: true,
    maintenance: '2500',
    maintenancePeriod: 'quarterly',
    maintenanceIncluded: 'no',
    brokerage: '1.5',
    rentMode: 'lease',
    parkingCharges: 'separate',
    paintingCharges: 'one_month',
    utilitiesIncluded: ['water'],
    rentOffers: ['free_rental_agreement', 'zero_brokerage'],
    currentCondition: 'vacant',
    openSides: '4',
    roadWidth: '30',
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
    // Land is typed in sq yd.
    areaUnit: 'sqyd',
    area: '267',
    brokerage: '2',
    isUnderLoan: 'no',
  },
  'farm land in bighas, where the state has a usual bigha': {
    ...BASE,
    state: 'Uttar Pradesh',
    purpose: 'sale',
    category: 'plot',
    propertyType: 'agricultural',
    price: '4000000',
    areaUnit: 'bigha',
    bighaSqft: '27000',
    area: '2.5',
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
    maintenance: '1200',
    flooring: ['granite'],
    parking: 'both',
    coveredParking: '2',
    roadWidth: '40',
    currentCondition: 'own_business',
    hasSimilarUnits: true,
    utilitiesIncluded: ['electricity', 'water'],
  },
  'an office for sale, already rented out': {
    ...BASE,
    purpose: 'sale',
    category: 'commercial',
    propertyType: 'commercial_office',
    propertySubtype: 'ready_to_move',
    transactionType: 'resale',
    price: '24000000',
    area: '2400',
    buildingType: 'business_park',
    zoneType: 'commercial',
    locationHub: 'it_park',
    seatsMin: '30',
    seatsMax: '40',
    cabins: '3',
    meetingRooms: '0',
    willModifyInteriors: 'no',
    hasFireNoc: 'yes',
    hasOccupancyCertificate: 'yes',
    pantry: 'dry',
    privateWashrooms: '2',
    sharedWashrooms: '0',
    passengerLifts: '2',
    serviceLifts: '1',
    staircases: '2',
    idealFor: ['Office', 'Bank', 'Call centre'],
    currentCondition: 'rented',
    currentBusiness: ['Office'],
    isPreLeased: 'yes',
    currentLeaseRent: '150000',
    leaseYearsRemaining: '4',
    // Typed before "yes": the no-branch is not sent.
    expectedRoi: '8',
  },
  'a shop for sale, not rented out': {
    ...BASE,
    purpose: 'sale',
    category: 'commercial',
    propertyType: 'commercial_shop',
    transactionType: 'new',
    price: '9000000',
    area: '450',
    buildingType: 'independent_shop',
    pantry: 'none',
    privateWashrooms: '1',
    passengerLifts: '0',
    entranceWidthFt: '12',
    locatedNear: ['entrance', 'stairs'],
    isCornerProperty: 'yes',
    isMainRoadFacing: 'no',
    ceilingHeightFt: '14',
    idealFor: ['Retail', 'Clinic'],
    isPreLeased: 'no',
    expectedRoi: '7.5',
    // Typed before "no": the yes-branch is not sent.
    currentLeaseRent: '90000',
  },
  'an office to rent, with its lease terms': {
    ...BASE,
    purpose: 'rent',
    category: 'commercial',
    propertyType: 'commercial_office',
    price: '120000',
    deposit: '600000',
    area: '3000',
    seatsMin: '50',
    zoneType: 'special_economic_zone',
    isDepositNegotiable: true,
    leaseDuration: '9',
    rentEscalation: '5',
    isDgUpsIncluded: 'yes',
    lockInMonths: '96',
    noticeMonths: '3',
  },
  'a plot for sale, leased out, with its land details': {
    ...BASE,
    purpose: 'sale',
    category: 'plot',
    propertyType: 'plot',
    price: '3600000',
    areaUnit: 'sqyd',
    area: '133',
    plotLength: '30',
    plotBreadth: '40',
    floorsAllowed: '3',
    hasConstruction: 'yes',
    constructionTypes: ['shed', 'washroom'],
    electricityConnection: 'board',
    sewage: 'underground',
    waterSupply: 'none',
    isPreLeased: 'yes',
    currentLeaseRent: '20000',
    leaseYearsRemaining: '2',
  },
  'agricultural land with its land details': {
    ...BASE,
    purpose: 'sale',
    category: 'plot',
    propertyType: 'agricultural',
    price: '5000000',
    areaUnit: 'acre',
    area: '2',
    plotLength: '400',
    plotBreadth: '218',
    // Asked of a plot, not of farm land.
    floorsAllowed: '2',
    hasConstruction: 'no',
    constructionTypes: ['rooms'],
    electricityConnection: 'solar',
    sewage: 'none',
    isPreLeased: 'no',
    // A return is asked of commercial space only.
    expectedRoi: '5',
  },
};

/** The request read back the way the server returns it: every field on the listing, the private ones beside it. */
function asOwned(draft: OwnerListingDraft): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, ...shown } = sent;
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
    noBrokerResponses,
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

  test('every new answer in the samples reaches the request', () => {
    const flat = toListingRequest(toFields(SAMPLES['a flat for sale']!));
    expect(flat).toMatchObject({
      priceDisplay: 'negotiable',
      isPriceNegotiable: true,
      bedroomSizes: [
        { lengthFt: 12, breadthFt: 10 },
        { lengthFt: 10, breadthFt: 10 },
      ],
      coveredParking: 1,
      openParking: 0,
      roadWidthFt: 30,
      areaUnit: 'sqm',
      builtUpAreaSqft: 1399,
      noBrokerResponses: true,
      availableFrom: '2027-03-01',
    });
    const house = toListingRequest(toFields(SAMPLES['a house to rent, shared, with house rules']!));
    expect(house).toMatchObject({ brokerageBp: 150, maintenancePeriod: 'quarterly', rentMode: 'lease' });
    expect(house).not.toHaveProperty('noBrokerResponses', true);
  });

  test('an answer turned off is sent as off, so an autosave clears what an earlier one stored', () => {
    const flat = SAMPLES['a flat for sale']!;
    const patch = toDraftPatch({
      ...flat,
      priceDisplay: 'fixed',
      noBrokerResponses: false,
      hasSimilarUnits: false,
      priceIncludes: [],
      flooring: [],
    });
    expect(patch).toMatchObject({
      priceDisplay: 'fixed',
      isPriceNegotiable: false,
      noBrokerResponses: false,
      hasSimilarUnits: false,
      priceIncludes: [],
      flooring: [],
    });
  });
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

/**
 * The server checks every request against the contract; these samples must
 * pass the same check here, so a range or list size the form gets wrong
 * fails in this test rather than at the poster's last step.
 */
describe('what the form sends is a request the contract accepts', () => {
  for (const [name, draft] of Object.entries(SAMPLES)) {
    test(name, () => {
      const submit = zSubmitListingRequest.safeParse(toListingRequest(toFields(draft)));
      expect(submit.success ? [] : submit.error.issues).toEqual([]);
      const patch = zUpdateListingRequest.safeParse(toDraftPatch(draft));
      expect(patch.success ? [] : patch.error.issues).toEqual([]);
    });
  }
});

/**
 * The server refuses a field of one kind given on another, and a false or a 0
 * counts as given. Copied from assertKindDetails in
 * apps/api/src/modules/estate/listings/listings.service.ts: keep them in step.
 */
const API_COMMERCIAL_TYPES = new Set(['commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'hospitality', 'other_commercial']);
const API_LAND_TYPES = new Set(['plot', 'agricultural']);
const COMMERCIAL_ONLY = ['zoneType', 'locationHub', 'buildingType', 'pantry', 'seatsMin', 'seatsMax', 'cabins', 'meetingRooms', 'passengerLifts', 'serviceLifts', 'staircases', 'privateWashrooms', 'sharedWashrooms', 'entranceWidthFt', 'ceilingHeightFt', 'locatedNear', 'idealFor', 'currentBusiness', 'hasFireNoc', 'hasOccupancyCertificate', 'willModifyInteriors'];
const PLOT_ONLY = ['plotLengthFt', 'plotBreadthFt', 'floorsAllowed', 'constructionTypes', 'electricityConnection', 'sewage'];
const SALE_ONLY = ['isPreLeased', 'currentLeaseRentPaise', 'leaseYearsRemaining', 'expectedRoiBp'];
const RENT_ONLY = ['leaseDurationYears', 'rentEscalationBp', 'isDgUpsIncluded', 'allowedInHouse'];

/** A value the poster actually gave: not left out, not null, not an empty list. */
function given(value: unknown): boolean {
  return value != null && !(Array.isArray(value) && value.length === 0);
}

/** The fields the server would refuse in what this draft sends, checked against the draft's own kind. */
function refused(draft: OwnerListingDraft, sent: object): string[] {
  const fields = sent as Record<string, unknown>;
  const type = draft.propertyType;
  const wrong = (keys: string[], allowed: boolean) => (allowed ? [] : keys.filter((key) => given(fields[key])));
  return [
    ...wrong(COMMERCIAL_ONLY, API_COMMERCIAL_TYPES.has(type)),
    ...wrong(PLOT_ONLY, API_LAND_TYPES.has(type)),
    ...wrong(SALE_ONLY, draft.purpose === 'sale'),
    ...wrong(RENT_ONLY, draft.purpose === 'rent'),
    ...(draft.purpose === 'sale' && given(fields.isDepositNegotiable) ? ['isDepositNegotiable'] : []),
  ];
}

const office = SAMPLES['an office for sale, already rented out']!;
const officeToRent = SAMPLES['an office to rent, with its lease terms']!;
const plot = SAMPLES['a plot for sale, leased out, with its land details']!;
/** Drafts whose kind or purpose changed after these answers were given: they stay in the form, unsent. */
const CHANGED: Record<string, OwnerListingDraft> = {
  'an office switched to a flat': { ...office, category: 'residential', propertyType: 'apartment', bedrooms: '2' },
  'a plot switched to a flat': { ...plot, category: 'residential', propertyType: 'apartment', bedrooms: '2', waterSupply: 'both' },
  'an office for sale switched to rent': { ...office, purpose: 'rent', transactionType: '' },
  'an office to rent switched to sale': { ...officeToRent, purpose: 'sale', transactionType: 'resale' },
  'a shop switched to a warehouse': { ...SAMPLES['a shop for sale, not rented out']!, propertyType: 'warehouse' },
};

describe('sends nothing the API refuses for its kind', () => {
  for (const [name, draft] of Object.entries({ ...SAMPLES, ...CHANGED })) {
    test(name, () => {
      expect(refused(draft, toFields(draft))).toEqual([]);
      expect(refused(draft, toListingRequest(toFields(draft)))).toEqual([]);
      expect(refused(draft, toDraftPatch(draft))).toEqual([]);
    });
  }

  test('none of a changed draft\'s stale answers are sent', () => {
    const flat = toListingRequest(toFields(CHANGED['an office switched to a flat']!));
    for (const key of [...COMMERCIAL_ONLY, 'isCornerProperty', 'isMainRoadFacing']) expect(flat).not.toHaveProperty(key, expect.anything());
    // A flat for sale is not asked whether it is leased out.
    expect(flat).not.toHaveProperty('isPreLeased', expect.anything());
    const plotFlat = toListingRequest(toFields(CHANGED['a plot switched to a flat']!));
    for (const key of PLOT_ONLY) expect(plotFlat).not.toHaveProperty(key, expect.anything());
    const rented = toListingRequest(toFields(CHANGED['an office for sale switched to rent']!));
    for (const key of SALE_ONLY) expect(rented).not.toHaveProperty(key, expect.anything());
    const sold = toListingRequest(toFields(CHANGED['an office to rent switched to sale']!));
    for (const key of [...RENT_ONLY, 'isDepositNegotiable']) expect(sold).not.toHaveProperty(key, expect.anything());
    const warehouse = toListingRequest(toFields(CHANGED['a shop switched to a warehouse']!));
    expect(warehouse).not.toHaveProperty('entranceWidthFt', expect.anything());
    expect(warehouse).not.toHaveProperty('buildingType', expect.anything());
    expect(warehouse).toMatchObject({ ceilingHeightFt: 14 });
  });

  test('every commercial and land answer reaches the request, 0 and false included', () => {
    expect(toListingRequest(toFields(office))).toMatchObject({
      buildingType: 'business_park',
      zoneType: 'commercial',
      locationHub: 'it_park',
      seatsMin: 30,
      seatsMax: 40,
      meetingRooms: 0,
      sharedWashrooms: 0,
      willModifyInteriors: false,
      hasFireNoc: true,
      idealFor: ['Office', 'Bank', 'Call centre'],
      currentBusiness: ['Office'],
      isPreLeased: true,
      currentLeaseRentPaise: 150_000_00,
      leaseYearsRemaining: 4,
    });
    expect(toListingRequest(toFields(office))).not.toHaveProperty('expectedRoiBp', expect.anything());
    const shop = toListingRequest(toFields(SAMPLES['a shop for sale, not rented out']!));
    expect(shop).toMatchObject({ isPreLeased: false, expectedRoiBp: 750, passengerLifts: 0, locatedNear: ['entrance', 'stairs'] });
    expect(shop).not.toHaveProperty('currentLeaseRentPaise', expect.anything());
    expect(toListingRequest(toFields(officeToRent))).toMatchObject({
      isDepositNegotiable: true,
      leaseDurationYears: 9,
      rentEscalationBp: 500,
      isDgUpsIncluded: true,
      lockInMonths: 96,
    });
    expect(toListingRequest(toFields(plot))).toMatchObject({
      plotLengthFt: 30,
      plotBreadthFt: 40,
      floorsAllowed: 3,
      constructionTypes: ['shed', 'washroom'],
      waterSupply: 'none',
      isPreLeased: true,
    });
    const farm = toListingRequest(toFields(SAMPLES['agricultural land with its land details']!));
    expect(farm).toMatchObject({ electricityConnection: 'solar', sewage: 'none', isPreLeased: false });
    for (const key of ['floorsAllowed', 'constructionTypes', 'expectedRoiBp']) expect(farm).not.toHaveProperty(key, expect.anything());
  });
});

describe('the RERA number on a server draft', () => {
  test('is cleared once the sale is no longer under construction, or the field is rubbed out', () => {
    const building = SAMPLES['a flat being built, for sale']!;
    expect(toDraftPatch(building).reraNumber).toBe('PRM/KA/RERA/1251');
    expect(toDraftPatch({ ...building, possession: 'ready' }).reraNumber).toBeNull();
    expect(toDraftPatch({ ...building, reraNumber: '  ' }).reraNumber).toBeNull();
  });
});
