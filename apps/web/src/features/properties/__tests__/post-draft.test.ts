import { describe, expect, test } from 'vitest';
import type { OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { zSubmitListingRequest, zUpdateListingRequest } from '@buybuild/contracts/schemas';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { amenityOptions, withPowerBackup } from '@buybuild/utils/listing-form/amenities';
import { draftKey, fromOwnedListing, startRequest, toDraftPatch } from '@buybuild/utils/listing-form/post-draft';
import {
  EMPTY_DRAFT,
  newPgRoom,
  postSteps,
  stepErrors,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { loadDraft } from '../post-draft-storage';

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
  videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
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
    // The review step (PR 6b): visits, who shows it, a second number, papers and the owner's choices.
    visitDays: 'weekdays',
    visitAllDay: false,
    visitFrom: '10:00',
    visitTo: '18:00',
    shownBy: 'neighbour',
    secondaryPhone: '98450 12345',
    khata: 'a_khata',
    heldDocs: ['saleDeed', 'occupancyCertificate'],
    isExclusive: true,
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
    otherRooms: ['pooja', 'study'],
    overlooking: ['park', 'main_road'],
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
    visitDays: 'weekends',
    shownBy: 'tenant',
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
  'a PG with its charges, rules and rooms': {
    ...BASE,
    role: 'agent',
    agentMandate: 'authorized_agent',
    purpose: 'rent',
    category: 'pg',
    propertyType: 'pg',
    pgName: 'Lakeview PG',
    pgFor: 'men',
    meals: ['breakfast', 'lunch', 'dinner'],
    weekendMeals: ['lunch'],
    foodCharges: 'fixed_monthly',
    foodCharge: '3000',
    pgRentIncludes: ['water', 'wifi'],
    moveInCharge: '5000',
    electricityCharge: '800',
    pgTotalBeds: '40',
    commonAreas: ['living_room', 'dining_hall'],
    pgServices: ['laundry', 'warden'],
    pgManagedBy: 'caretaker',
    isManagerOnSite: 'no',
    pgNoticeDays: '30',
    pgLockInDays: '0',
    allowedInHouse: ['smoking'],
    furnishing: 'fully_furnished',
    parking: 'two_wheeler',
    brokerage: '2',
    guests: 'yes',
    nonVeg: 'yes',
    pgRooms: [
      { ...newPgRoom('3'), rent: '7000', totalBeds: '24', beds: '4', facilities: ['cupboard', 'bedding'] },
      { ...newPgRoom('1'), rent: '11000', hasAc: true, totalBeds: '6', facilities: ['tv', 'study_table', 'geyser'] },
    ],
  },
  'a PG from its owner, who wants no brokers': {
    ...BASE,
    purpose: 'rent',
    category: 'pg',
    propertyType: 'pg',
    pgFor: 'anyone',
    noBrokerResponses: true,
    pgRentIncludes: ['electricity'],
    // Included in rent, so its own charge is not asked or sent.
    electricityCharge: '500',
    pgRooms: [{ ...newPgRoom('2'), rent: '6000' }],
  },
  'a flat for a flatmate, with house rules': {
    ...BASE,
    purpose: 'rent',
    propertyType: 'apartment',
    occupancy: 'flatmates',
    price: '9000',
    bedrooms: '3',
    area: '1400',
    flatmateRoomType: 'private_room',
    flatmateRoomFeatures: ['attached_bathroom', 'balcony'],
    // A flatmate is not asked who may rent.
    tenants: ['family'],
    nonVeg: 'no',
    pets: 'yes',
    allowedInHouse: ['drinking', 'party'],
  },
  'a plot for sale': {
    ...BASE,
    role: 'builder',
    purpose: 'sale',
    category: 'plot',
    propertyType: 'plot',
    reraApproved: 'yes',
    visitDays: 'everyday',
    heldDocs: ['conversionCertificate'],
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
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone, ...shown } =
    sent;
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
    isExclusive,
    shownBy,
    secondaryPhone,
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
const PLOT_ONLY = ['plotLengthFt', 'plotBreadthFt', 'floorsAllowed', 'constructionTypes', 'electricityConnection', 'sewage', 'reraApproved'];
/** Not on a PG, flatmates or land (V6, V7); papers on a sale only; an owner's choices from an owner only. */
const SHOWING = ['shownBy', 'secondaryPhone'];
const OWNER_ONLY = ['isExclusive'];
const SALE_ONLY = ['isPreLeased', 'currentLeaseRentPaise', 'leaseYearsRemaining', 'expectedRoiBp'];
const RENT_ONLY = ['leaseDurationYears', 'rentEscalationBp', 'isDgUpsIncluded', 'allowedInHouse'];
const PG_ONLY = ['pgTotalBeds', 'weekendMeals', 'foodCharges', 'foodChargePaise', 'pgRentIncludes', 'moveInChargePaise', 'electricityChargePaise', 'pgNoticeDays', 'pgLockInDays', 'commonAreas', 'pgServices', 'pgManagedBy', 'isManagerOnSite'];
const FLATMATES_ONLY = ['flatmateRoomType', 'flatmateRoomFeatures'];
/** The API takes these on any kind; the form asks them of homes only (onboarding PR 5a). */
const HOME_ONLY = ['otherRooms', 'overlooking'];
/** pgRent: who a PG is for and its rooms, on a PG only. */
const PG_RENT = ['pgFor', 'pgRoomOptions'];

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
    ...wrong([...PG_ONLY, ...PG_RENT], type === 'pg'),
    // The occupancy the listing is sent with, which the server checks against.
    ...wrong(FLATMATES_ONLY, toFields(draft).occupancy === 'flatmates'),
    ...wrong(HOME_ONLY, !API_COMMERCIAL_TYPES.has(type) && !API_LAND_TYPES.has(type) && type !== 'pg'),
    ...(draft.purpose === 'sale' && given(fields.isDepositNegotiable) ? ['isDepositNegotiable'] : []),
    ...wrong(SHOWING, !API_LAND_TYPES.has(type) && type !== 'pg' && toFields(draft).occupancy !== 'flatmates'),
    ...wrong(['legalDocs'], draft.purpose === 'sale'),
    ...wrong(OWNER_ONLY, draft.role === 'owner'),
    ...(draft.role !== 'owner' && fields.shareWithAgents === false ? ['shareWithAgents'] : []),
  ];
}

const office = SAMPLES['an office for sale, already rented out']!;
const officeToRent = SAMPLES['an office to rent, with its lease terms']!;
const plot = SAMPLES['a plot for sale, leased out, with its land details']!;
/** Drafts whose kind or purpose changed after these answers were given: they stay in the form, unsent. */
const flatSold = SAMPLES['a flat for sale']!;
const CHANGED: Record<string, OwnerListingDraft> = {
  'a flat with rooms and views switched to an office': { ...flatSold, category: 'commercial', propertyType: 'commercial_office' },
  'a flat with rooms and views switched to a plot': { ...flatSold, category: 'plot', propertyType: 'plot' },
  'a flat with rooms and views switched to a PG': { ...SAMPLES['a PG']!, otherRooms: ['pooja'], overlooking: ['park'] },
  'an office switched to a flat': { ...office, category: 'residential', propertyType: 'apartment', bedrooms: '2' },
  'a plot switched to a flat': { ...plot, category: 'residential', propertyType: 'apartment', bedrooms: '2', waterSupply: 'both' },
  'an office for sale switched to rent': { ...office, purpose: 'rent', transactionType: '' },
  'an office to rent switched to sale': { ...officeToRent, purpose: 'sale', transactionType: 'resale' },
  'a shop switched to a warehouse': { ...SAMPLES['a shop for sale, not rented out']!, propertyType: 'warehouse' },
  'a PG switched to a flat to rent': {
    ...SAMPLES['a PG with its charges, rules and rooms']!,
    category: 'residential',
    propertyType: 'apartment',
    price: '15000',
    bedrooms: '2',
    area: '1000',
  },
  'a flat for sale with its papers and second number switched to a PG': {
    ...SAMPLES['a PG']!,
    shownBy: 'neighbour',
    secondaryPhone: '9845012345',
    heldDocs: ['saleDeed'],
    khata: 'a_khata',
    reraApproved: 'yes',
  },
  'a plot with its RERA approval switched to a flat for a flatmate': {
    ...SAMPLES['a flat for a flatmate, with house rules']!,
    reraApproved: 'no',
    shownBy: 'owner',
    secondaryPhone: '9845012345',
  },
  'an owner\'s flat with their choices switched to an agent\'s': {
    ...flatSold,
    role: 'agent',
    agentMandate: 'authorized_agent',
  },
  'a flatmate listing switched to the whole place': { ...SAMPLES['a flat for a flatmate, with house rules']!, occupancy: 'whole' },
  'a flat to rent with house rules switched to sale': {
    ...SAMPLES['a flat for a flatmate, with house rules']!,
    purpose: 'sale',
    transactionType: 'resale',
    occupancy: '',
  },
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

  test('none of a switched PG\'s, flatmate\'s or rental\'s answers are sent', () => {
    const flat = toListingRequest(toFields(CHANGED['a PG switched to a flat to rent']!));
    for (const key of [...PG_ONLY, ...PG_RENT]) expect(flat).not.toHaveProperty(key, expect.anything());
    // House rules still belong to a flat for rent.
    expect(flat).toMatchObject({ allowedInHouse: ['smoking'] });
    const whole = toListingRequest(toFields(CHANGED['a flatmate listing switched to the whole place']!));
    for (const key of FLATMATES_ONLY) expect(whole).not.toHaveProperty(key, expect.anything());
    expect(whole).toMatchObject({ occupancy: 'whole', preferredTenants: ['family'] });
    const sold = toListingRequest(toFields(CHANGED['a flat to rent with house rules switched to sale']!));
    for (const key of [...RENT_ONLY, ...FLATMATES_ONLY, 'petsAllowed', 'nonVegAllowed']) {
      expect(sold).not.toHaveProperty(key, expect.anything());
    }
  });

  test('every PG and flatmate answer reaches the request, 0 and false included', () => {
    const pg = toListingRequest(toFields(SAMPLES['a PG with its charges, rules and rooms']!));
    expect(pg).toMatchObject({
      pgTotalBeds: 40,
      weekendMeals: ['lunch'],
      foodCharges: 'fixed_monthly',
      foodChargePaise: 3_000_00,
      pgRentIncludes: ['water', 'wifi'],
      moveInChargePaise: 5_000_00,
      electricityChargePaise: 800_00,
      commonAreas: ['living_room', 'dining_hall'],
      pgServices: ['laundry', 'warden'],
      pgManagedBy: 'caretaker',
      isManagerOnSite: false,
      pgNoticeDays: 30,
      pgLockInDays: 0,
      allowedInHouse: ['smoking'],
      furnishing: 'fully_furnished',
      parking: 'two_wheeler',
      brokerageBp: 200,
      monthlyRentPaise: 7_000_00,
    });
    expect(pg.pgRoomOptions?.[0]).toMatchObject({ sharing: 3, totalBeds: 24, bedsAvailable: 4, facilities: ['cupboard', 'bedding'] });
    expect(pg.pgRoomOptions?.[1]).toMatchObject({ sharing: 1, hasAc: true, totalBeds: 6, facilities: ['tv', 'geyser', 'study_table'] });
    // Days, not months, for a PG.
    expect(pg).not.toHaveProperty('noticeMonths', expect.anything());
    expect(pg).not.toHaveProperty('lockInMonths', expect.anything());
    expect(pg).not.toHaveProperty('furnishingItems', expect.anything());
    const owner = toListingRequest(toFields(SAMPLES['a PG from its owner, who wants no brokers']!));
    expect(owner).toMatchObject({ noBrokerResponses: true, pgRentIncludes: ['electricity'] });
    for (const key of ['electricityChargePaise', 'foodCharges', 'weekendMeals', 'brokerageBp']) {
      expect(owner).not.toHaveProperty(key, expect.anything());
    }
    expect(owner.pgRoomOptions?.[0]).not.toHaveProperty('facilities', expect.anything());
    const flatmate = toListingRequest(toFields(SAMPLES['a flat for a flatmate, with house rules']!));
    expect(flatmate).toMatchObject({
      occupancy: 'flatmates',
      flatmateRoomType: 'private_room',
      flatmateRoomFeatures: ['attached_bathroom', 'balcony'],
      allowedInHouse: ['drinking', 'party'],
      nonVegAllowed: false,
      petsAllowed: true,
    });
    expect(flatmate).not.toHaveProperty('preferredTenants', expect.anything());
  });

  test('a PG saved with its notice in months comes back in days, and is sent in days', () => {
    const owned = asOwned(SAMPLES['a PG']!);
    const back = fromOwnedListing({ ...owned, listing: { ...owned.listing, noticeMonths: 1, lockInMonths: 2 } });
    expect(back).toMatchObject({ pgNoticeDays: '30', pgLockInDays: '60' });
    const patch = toDraftPatch(back);
    expect(patch).toMatchObject({ pgNoticeDays: 30, pgLockInDays: 60 });
    expect(patch).not.toHaveProperty('noticeMonths', expect.anything());
    expect(patch).not.toHaveProperty('lockInMonths', expect.anything());
  });

  test('a long lock-in in months comes back as the most days the form takes', () => {
    const owned = asOwned(SAMPLES['a PG']!);
    const back = fromOwnedListing({ ...owned, listing: { ...owned.listing, noticeMonths: 13, lockInMonths: 25 } });
    expect(back).toMatchObject({ pgNoticeDays: '365', pgLockInDays: '730' });
    expect(stepErrors('amenities', { ...back, isOwner: true })).toEqual({});
  });

  test('a room that lists AC or a bathroom only in its facilities keeps them as its kind', () => {
    const owned = asOwned(SAMPLES['a PG with its charges, rules and rooms']!);
    const room = owned.listing.pgRoomOptions![0]!;
    const listing = { ...owned.listing, pgRoomOptions: [{ ...room, hasAc: false, hasAttachedBath: false, facilities: ['ac', 'attached_bathroom', 'cupboard'] as typeof room.facilities }] };
    const back = fromOwnedListing({ ...owned, listing });
    expect(back.pgRooms[0]).toMatchObject({ hasAc: true, hasAttachedBath: true, facilities: ['cupboard'] });
    expect(toDraftPatch(back).pgRoomOptions?.[0]).toMatchObject({ hasAc: true, hasAttachedBath: true });
  });

  test('a notice of more than 12 months is refused before the API sees it', () => {
    const house = { ...SAMPLES['a house to rent, shared, with house rules']!, isOwner: true };
    expect(stepErrors('amenities', { ...house, noticeMonths: '13' })).toMatchObject({
      noticeMonths: 'Enter a notice of up to 12 months, or leave it empty.',
    });
    expect(toFields({ ...house, noticeMonths: '13' }).noticeMonths).toBeUndefined();
    expect(toFields({ ...house, noticeMonths: '12' }).noticeMonths).toBe(12);
  });

  test('pets and visitors a listing allows stay allowed through an edit', () => {
    const owned = asOwned(SAMPLES['a flat for a flatmate, with house rules']!);
    const back = fromOwnedListing({ ...owned, listing: { ...owned.listing, allowedInHouse: ['pets', 'smoking', 'visitors'] } });
    expect(back.allowedInHouse).toEqual(['pets', 'smoking', 'visitors']);
    expect(toDraftPatch(back).allowedInHouse).toEqual(['smoking', 'pets', 'visitors']);
  });

  test('a PG goes through all seven steps, and its price step checks only its charges', () => {
    const pg = SAMPLES['a PG with its charges, rules and rooms']!;
    expect(postSteps(pg)).toEqual(['basics', 'location', 'details', 'pricing', 'photos', 'amenities', 'review']);
    expect(stepErrors('pricing', pg)).toEqual({});
    expect(stepErrors('pricing', { ...pg, foodCharge: 'abc', moveInCharge: '5k', electricityCharge: 'x' })).toEqual({
      foodCharge: expect.any(String),
      moveInCharge: expect.any(String),
      electricityCharge: expect.any(String),
    });
    expect(stepErrors('amenities', { ...pg, isOwner: true, pgNoticeDays: '366', pgLockInDays: '731' })).toEqual({
      pgNoticeDays: 'Enter a notice of up to 365 days, or leave it empty.',
      pgLockInDays: 'Enter a lock-in of up to 730 days, or leave it empty.',
    });
  });
});

describe('the YouTube link on a server draft', () => {
  const WATCH = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  test('is sent as the stored watch link, and comes back as it', () => {
    const flat = SAMPLES['a flat for sale']!;
    expect(toListingRequest(toFields(flat)).videoUrl).toBe(WATCH);
    expect(toDraftPatch(flat).videoUrl).toBe(WATCH);
    expect(fromOwnedListing(asOwned(flat)).videoUrl).toBe(WATCH);
  });

  test('is cleared with null once rubbed out, and not sent while it is not a YouTube link', () => {
    const flat = SAMPLES['a flat for sale']!;
    expect(toDraftPatch({ ...flat, videoUrl: '  ' }).videoUrl).toBeNull();
    expect(toListingRequest(toFields({ ...flat, videoUrl: '' })).videoUrl).toBeUndefined();
    expect(toDraftPatch({ ...flat, videoUrl: 'https://vimeo.com/1' }).videoUrl).toBeUndefined();
  });

  test('a listing with none comes back empty, never undefined', () => {
    const flat = SAMPLES['a flat for sale']!;
    expect(fromOwnedListing(asOwned({ ...flat, videoUrl: '' })).videoUrl).toBe('');
  });

  test('a draft saved in this browser before the link was asked loads with it empty', () => {
    const older: Partial<OwnerListingDraft> = { ...SAMPLES['a flat for sale']! };
    delete older.videoUrl;
    localStorage.setItem('buybuild_owner_listing_draft_v1', JSON.stringify(older));
    try {
      expect(loadDraft().videoUrl).toBe('');
    } finally {
      localStorage.clear();
    }
  });
});

describe('the photos step checks what the server checks', () => {
  const flat = SAMPLES['a flat for sale']!;

  test('a phone number or email in the title or description is refused there', () => {
    expect(stepErrors('photos', { ...flat, description: 'Call +91 98450 12345' }).description).toMatch(
      /^Remove phone numbers, emails and links from the description/,
    );
    expect(stepErrors('photos', { ...flat, title: '2 BHK, mail owner@example.com' }).title).toMatch(
      /^Remove phone numbers, emails and links from the title/,
    );
  });

  test('a listing code passes', () => {
    const errors = stepErrors('photos', { ...flat, description: 'Listed as PROP-2026-000001 in Vidyanagar.' });
    expect(errors).toEqual({});
  });

  test('a link that is not YouTube is refused; an empty one is fine', () => {
    expect(stepErrors('photos', { ...flat, videoUrl: 'https://vimeo.com/1' }).videoUrl).toBe('Paste a YouTube link.');
    expect(stepErrors('photos', { ...flat, videoUrl: '' })).toEqual({});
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

/** A listing saved before PR 5a, with ticks a newer question now asks. Built by hand: toFields would drop them. */
function legacy(draft: OwnerListingDraft, listing: Partial<PublicListing>): OwnerListingDraft {
  const owned = asOwned(draft);
  return fromOwnedListing({ ...owned, listing: { ...owned.listing, ...listing } });
}

describe('rooms, views and ticks a newer question asks (onboarding PR 5a)', () => {
  test('other rooms and views come back as they were sent, and only on a home', () => {
    const back = fromOwnedListing(asOwned(SAMPLES['a flat for sale']!));
    expect(back).toMatchObject({ otherRooms: ['pooja', 'study'], overlooking: ['park', 'main_road'] });
    expect(toListingRequest(toFields(back))).toMatchObject({ otherRooms: ['pooja', 'study'], overlooking: ['park', 'main_road'] });
    const odd = legacy(SAMPLES['a flat for sale']!, {
      otherRooms: ['pooja', 'attic'] as unknown as PublicListing['otherRooms'],
      overlooking: ['sea'] as unknown as PublicListing['overlooking'],
    });
    expect(odd).toMatchObject({ otherRooms: ['pooja'], overlooking: [] });
    // Asked and left empty, it is sent empty, so an edit that unticks the last one clears it.
    expect(toListingRequest(toFields(odd)).overlooking).toEqual([]);
    const farm = toListingRequest(toFields({ ...SAMPLES['a flat for sale']!, propertyType: 'farmhouse' }));
    expect(farm).toMatchObject({ otherRooms: ['pooja', 'study'] });
    expect(farm.overlooking).toBeUndefined();
  });

  test("a house's servant room is added to its other rooms", () => {
    const house = SAMPLES['a house to rent, shared, with house rules']!;
    const back = legacy(house, { amenities: ['garden', 'servant_room'], otherRooms: undefined });
    expect(back).toMatchObject({ amenities: ['garden'], otherRooms: ['servant'] });
    expect(toListingRequest(toFields(back))).toMatchObject({ amenities: ['garden'], otherRooms: ['servant'] });
    expect(legacy(house, { amenities: ['servant_room'], otherRooms: ['pooja'] })).toMatchObject({ amenities: [], otherRooms: ['pooja', 'servant'] });
    expect(legacy(house, { amenities: ['servant_room'], otherRooms: ['servant'] }).otherRooms).toEqual(['servant']);
  });

  test("a shop's main-road tick answers the main-road question when it is blank", () => {
    const shop = SAMPLES['a shop to rent']!;
    const back = legacy(shop, { amenities: ['main_road_facing', 'washroom', 'glass_front'], isMainRoadFacing: undefined });
    expect(back.isMainRoadFacing).toBe('yes');
    // How many washrooms, and whose, is asked on the details step; the old tick stays until that is answered.
    const sent = toListingRequest(toFields(back));
    expect(sent).toMatchObject({ amenities: ['washroom', 'glass_front'], isMainRoadFacing: true });
    expect(toListingRequest(toFields({ ...back, sharedWashrooms: '1' })).amenities).toEqual(['glass_front']);
    expect(legacy(shop, { amenities: ['main_road_facing'], isMainRoadFacing: false }).isMainRoadFacing).toBe('no');
  });

  test("a PG's laundry and housekeeping are added to its services", () => {
    const pg = SAMPLES['a PG']!;
    const back = legacy(pg, { amenities: ['wifi', 'laundry', 'housekeeping'], pgServices: undefined });
    expect(back).toMatchObject({ amenities: ['wifi'], pgServices: ['laundry', 'room_cleaning'] });
    expect(toListingRequest(toFields(back))).toMatchObject({ amenities: ['wifi'], pgServices: ['laundry', 'room_cleaning'] });
    expect(legacy(pg, { amenities: ['laundry'], pgServices: ['warden'] }).pgServices).toEqual(['warden', 'laundry']);
    expect(legacy(pg, { amenities: ['laundry'], pgServices: ['laundry'] }).pgServices).toEqual(['laundry']);
  });

  test('a tick whose answer is not known is kept until the newer question is answered', () => {
    const office = legacy(SAMPLES['an office to rent, with its lease terms']!, {
      amenities: ['pantry', 'private_washroom', 'lift', 'cctv'],
      pantry: undefined,
      privateWashrooms: undefined,
      sharedWashrooms: undefined,
      passengerLifts: undefined,
      serviceLifts: undefined,
    });
    expect(office.pantry).toBe('');
    expect(toListingRequest(toFields(office)).amenities).toEqual(['pantry', 'private_washroom', 'lift', 'cctv']);
    const answered = { ...office, pantry: 'dry' as const, privateWashrooms: '2', passengerLifts: '1' };
    expect(toListingRequest(toFields(answered)).amenities).toEqual(['cctv']);
    const plot = legacy(SAMPLES['a plot for sale']!, {
      amenities: ['electricity', 'water_connection'],
      electricityConnection: undefined,
      waterSupply: undefined,
    });
    expect(plot).toMatchObject({ electricityConnection: '', waterSupply: '' });
    // Only old ticks left: they are still sent, not dropped by an empty list.
    expect(toListingRequest(toFields(plot)).amenities).toEqual(['electricity', 'water_connection']);
    const plotAnswered = { ...plot, electricityConnection: 'board' as const, waterSupply: 'borewell' as const };
    expect(toListingRequest(toFields(plotAnswered)).amenities).toEqual([]);
    // A lift is still a flat's amenity.
    expect(legacy(SAMPLES['a flat for sale']!, { amenities: ['lift'] }).amenities).toEqual(['lift']);
  });

  test('an old plain power backup is kept until a level is picked', () => {
    const flat = SAMPLES['a flat for sale']!;
    const back = legacy(flat, { amenities: ['gym', 'power_backup'] });
    expect(toListingRequest(toFields(back)).amenities).toEqual(['gym', 'power_backup']);
    const picked = { ...back, amenities: withPowerBackup(back.amenities, 'partial') };
    expect(toListingRequest(toFields(picked)).amenities).toEqual(['gym', 'power_backup_partial']);
  });

  test('"None" on a listing whose only amenity is an old power backup clears it', () => {
    const back = legacy(SAMPLES['a flat for sale']!, { amenities: ['power_backup'] });
    const none = { ...back, amenities: withPowerBackup(back.amenities, 'none'), noPowerBackup: true };
    expect(toDraftPatch(none).amenities).toEqual([]);
  });

  test('a home with no other rooms ticked sends them empty, so an edit clears them', () => {
    const flat = { ...SAMPLES['a flat for sale']!, otherRooms: [], overlooking: [] };
    expect(toListingRequest(toFields(flat))).toMatchObject({ otherRooms: [], overlooking: [] });
  });

  test('any other commercial space is asked its pantry, and keeps an old pantry tick until it answers', () => {
    const other = legacy({ ...SAMPLES['an office to rent, with its lease terms']!, propertyType: 'other_commercial' }, {
      amenities: ['pantry', 'cctv'],
      pantry: undefined,
    });
    expect(toListingRequest(toFields(other)).amenities).toEqual(['pantry', 'cctv']);
    const answered = toListingRequest(toFields({ ...other, pantry: 'wet' }));
    expect(answered).toMatchObject({ amenities: ['cctv'], pantry: 'wet' });
  });
});
