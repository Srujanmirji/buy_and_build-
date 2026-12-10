import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * The property onboarding spec (best of six platforms), part 1c: what only a
 * commercial property, a plot, a PG or a flatmate listing has.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000530') returning id`);
  const owner = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (details: Record<string, unknown>) =>
    estate.submit(
      {
        title: 'A property',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        ...details,
      } as never,
      owner,
    );
  const sale = (details: Record<string, unknown>) => post({ purpose: 'sale', salePricePaise: 1_00_00_000_00, ...details });
  const rental = (details: Record<string, unknown>) => post({ purpose: 'rent', monthlyRentPaise: 60_000_00, ...details });
  return { owner, estate, sale, rental };
}

const PG_BASE = {
  propertyType: 'pg',
  pgFor: 'anyone',
  pgRoomOptions: [{ sharing: 2, rentPaise: 8_000_00 }],
};

test('an office describes its zone, hub, building, seats, rooms, lifts, washrooms and papers', async () => {
  const { estate, rental } = await setup();
  const listing = await rental({
    propertyType: 'commercial_office',
    zoneType: 'commercial',
    locationHub: 'it_park',
    buildingType: 'business_park',
    seatsMin: 20,
    seatsMax: 40,
    cabins: 3,
    meetingRooms: 2,
    willModifyInteriors: true,
    pantry: 'dry',
    passengerLifts: 2,
    serviceLifts: 1,
    staircases: 2,
    privateWashrooms: 2,
    sharedWashrooms: 1,
    isCornerProperty: false,
    isMainRoadFacing: true,
    idealFor: ['corporate office', 'coaching institute'],
    currentBusiness: ['office'],
    hasFireNoc: true,
    hasOccupancyCertificate: true,
    leaseDurationYears: 3,
    lockInMonths: 84,
    rentEscalationBp: 500,
    isDgUpsIncluded: true,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.zoneType, 'commercial');
  assert.equal(shown.locationHub, 'it_park');
  assert.equal(shown.buildingType, 'business_park');
  assert.deepEqual([shown.seatsMin, shown.seatsMax, shown.cabins, shown.meetingRooms], [20, 40, 3, 2]);
  assert.equal(shown.pantry, 'dry');
  assert.deepEqual([shown.passengerLifts, shown.serviceLifts, shown.staircases], [2, 1, 2]);
  assert.deepEqual([shown.privateWashrooms, shown.sharedWashrooms], [2, 1]);
  assert.equal(shown.isMainRoadFacing, true);
  assert.deepEqual(shown.idealFor, ['corporate office', 'coaching institute']);
  assert.equal(shown.hasFireNoc, true);
  assert.equal(shown.lockInMonths, 84);
  assert.equal(shown.leaseDurationYears, 3);
  assert.equal(shown.rentEscalationBp, 500);
  assert.equal(shown.isDgUpsIncluded, true);
});

test('a shop for sale says whether it is pre-leased, at what rent, and the return it earns', async () => {
  const { estate, sale } = await setup();
  const listing = await sale({
    propertyType: 'commercial_shop',
    entranceWidthFt: 12,
    ceilingHeightFt: 14,
    locatedNear: ['entrance', 'elevator'],
    isPreLeased: true,
    currentLeaseRentPaise: 45_000_00,
    leaseYearsRemaining: 4,
    expectedRoiBp: 650,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.deepEqual([shown.entranceWidthFt, shown.ceilingHeightFt], [12, 14]);
  assert.deepEqual(shown.locatedNear, ['entrance', 'elevator']);
  assert.equal(shown.isPreLeased, true);
  assert.equal(shown.currentLeaseRentPaise, 45_000_00);
  assert.equal(shown.leaseYearsRemaining, 4);
  assert.equal(shown.expectedRoiBp, 650);
});

test('a plot gives its size, what may be built, the road, and its connections', async () => {
  const { estate, sale } = await setup();
  const listing = await sale({
    propertyType: 'plot',
    plotAreaSqft: 2_400,
    areaUnit: 'sqyd',
    plotLengthFt: 60,
    plotBreadthFt: 40,
    floorsAllowed: 3,
    openSides: 2,
    roadWidthFt: 30,
    constructionTypes: ['shed'],
    electricityConnection: 'board',
    sewage: 'underground',
    waterSupply: 'none',
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.deepEqual([shown.plotLengthFt, shown.plotBreadthFt, shown.floorsAllowed], [60, 40, 3]);
  assert.deepEqual([shown.openSides, shown.roadWidthFt], [2, 30]);
  assert.deepEqual(shown.constructionTypes, ['shed']);
  assert.equal(shown.electricityConnection, 'board');
  assert.equal(shown.sewage, 'underground');
  assert.equal(shown.waterSupply, 'none');
});

test('a PG lists deposits and facilities per room, food, charges, rules, services and who runs it', async () => {
  const { estate, rental } = await setup();
  const listing = await rental({
    ...PG_BASE,
    pgRoomOptions: [
      { sharing: 1, rentPaise: 12_000_00, depositPaise: 24_000_00, totalBeds: 4, facilities: ['ac', 'attached_bathroom'] },
      { sharing: 2, rentPaise: 8_000_00, depositPaise: 16_000_00, facilities: ['cupboard'] },
    ],
    pgTotalBeds: 30,
    weekendMeals: ['breakfast', 'dinner'],
    foodCharges: 'fixed_monthly',
    foodChargePaise: 3_000_00,
    pgRentIncludes: ['wifi', 'housekeeping'],
    moveInChargePaise: 2_000_00,
    electricityChargePaise: 500_00,
    pgNoticeDays: 30,
    pgLockInDays: 90,
    commonAreas: ['kitchen', 'study_room'],
    allowedInHouse: ['visitors'],
    pgServices: ['laundry', 'warden'],
    pgManagedBy: 'caretaker',
    isManagerOnSite: true,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.monthlyRentPaise, 8_000_00, 'still priced by the cheapest bed');
  assert.deepEqual(shown.pgRoomOptions?.[0]?.facilities, ['ac', 'attached_bathroom']);
  assert.equal(shown.pgRoomOptions?.[0]?.depositPaise, 24_000_00);
  assert.equal(shown.pgRoomOptions?.[0]?.totalBeds, 4);
  assert.equal(shown.pgTotalBeds, 30);
  assert.deepEqual(shown.weekendMeals, ['breakfast', 'dinner']);
  assert.equal(shown.foodCharges, 'fixed_monthly');
  assert.equal(shown.foodChargePaise, 3_000_00);
  assert.deepEqual(shown.pgRentIncludes, ['wifi', 'housekeeping']);
  assert.deepEqual([shown.moveInChargePaise, shown.electricityChargePaise], [2_000_00, 500_00]);
  assert.deepEqual([shown.pgNoticeDays, shown.pgLockInDays], [30, 90]);
  assert.deepEqual(shown.commonAreas, ['kitchen', 'study_room']);
  assert.deepEqual(shown.allowedInHouse, ['visitors']);
  assert.deepEqual(shown.pgServices, ['laundry', 'warden']);
  assert.equal(shown.pgManagedBy, 'caretaker');
  assert.equal(shown.isManagerOnSite, true);
});

test('a flat looking for a flatmate describes the room and the house rules', async () => {
  const { estate, rental } = await setup();
  const listing = await rental({
    propertyType: 'apartment',
    occupancy: 'flatmates',
    flatmateRoomType: 'private_room',
    flatmateRoomFeatures: ['attached_bathroom', 'balcony'],
    allowedInHouse: ['drinking'],
    nonVegAllowed: true,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.occupancy, 'flatmates');
  assert.equal(shown.flatmateRoomType, 'private_room');
  assert.deepEqual(shown.flatmateRoomFeatures, ['attached_bathroom', 'balcony']);
  assert.deepEqual(shown.allowedInHouse, ['drinking']);
});

test("each kind's details are refused on another kind of property or purpose", async () => {
  const { sale, rental } = await setup();
  await assert.rejects(rental({ propertyType: 'apartment', seatsMin: 10 }), { code: 'COMMERCIAL_DETAILS_ONLY' });
  await assert.rejects(sale({ propertyType: 'apartment', floorsAllowed: 2 }), { code: 'PLOT_DETAILS_ONLY' });
  await assert.rejects(rental({ propertyType: 'apartment', pgTotalBeds: 10 }), { code: 'NOT_A_PG' });
  await assert.rejects(rental({ propertyType: 'apartment', flatmateRoomType: 'private_room' }), {
    code: 'FLATMATE_DETAILS_ONLY',
  });
  await assert.rejects(rental({ propertyType: 'commercial_shop', expectedRoiBp: 500 }), {
    code: 'SALE_TERMS_FOR_SALE_ONLY',
  });
  await assert.rejects(sale({ propertyType: 'commercial_office', leaseDurationYears: 3 }), {
    code: 'RENT_TERMS_FOR_RENT_ONLY',
  });
  await assert.rejects(sale({ propertyType: 'commercial_shop', expectedRoiBp: 2_500 }), { code: 'ROI_OUT_OF_RANGE' });
});

test('an owner can correct the new details later', async () => {
  const { owner, estate, rental } = await setup();
  const listing = await rental({ ...PG_BASE, pgTotalBeds: 10 });

  await estate.update(listing.id, owner, { pgTotalBeds: 12, commonAreas: ['dining_hall'] } as never);
  await assert.rejects(estate.update(listing.id, owner, { cabins: 2 } as never), { code: 'COMMERCIAL_DETAILS_ONLY' });

  const shown = await estate.findPublic(listing.listingCode);
  assert.equal(shown.pgTotalBeds, 12);
  assert.deepEqual(shown.commonAreas, ['dining_hall']);
});

test('an edit is held to the listing\'s stored purpose and type', async () => {
  const { owner, estate, sale, rental } = await setup();
  const office = await rental({ propertyType: 'commercial_office', seatsMin: 10 });
  const flat = await sale({ propertyType: 'apartment', bedrooms: 2 });

  await assert.rejects(estate.update(office.id, owner, { isPreLeased: true } as never), {
    code: 'SALE_TERMS_FOR_SALE_ONLY',
  });
  await assert.rejects(estate.update(flat.id, owner, { seatsMin: 10 } as never), { code: 'COMMERCIAL_DETAILS_ONLY' });
  await estate.update(office.id, owner, { leaseDurationYears: 5 } as never);
});

test('retyping a listing clears the details its old kind had', async () => {
  const { owner, estate, rental } = await setup();
  const listing = await rental({
    propertyType: 'commercial_office',
    seatsMin: 20,
    hasFireNoc: true,
    idealFor: ['bank'],
    leaseDurationYears: 3,
  });

  await estate.update(listing.id, owner, { propertyType: 'apartment', bedrooms: 2 } as never);

  const shown = await estate.findPublic(listing.listingCode);
  assert.equal(shown.propertyType, 'apartment');
  assert.equal(shown.seatsMin ?? null, null);
  assert.equal(shown.hasFireNoc ?? null, null);
  assert.deepEqual(shown.idealFor ?? [], []);
  assert.equal(shown.leaseDurationYears, 3, 'rent terms belong to the purpose, which did not change');
});
