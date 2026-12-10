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
 * The property onboarding spec (best of six platforms), part 1b: what a home
 * is like inside, and everything its price does and does not cover.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000520') returning id`);
  const owner = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const sale = (details: Record<string, unknown> = {}) =>
    estate.submit(
      {
        title: 'A home',
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 60_00_000_00,
        ...details,
      } as never,
      owner,
    );
  const rental = (details: Record<string, unknown> = {}) =>
    sale({ purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 18_000_00, ...details });
  return { pg, owner, estate, sale, rental };
}

test('a home describes its rooms, floors, parking and what it looks over', async () => {
  const { estate, sale } = await setup();
  const listing = await sale({
    bedroomSizes: [{ lengthFt: 12, breadthFt: 11 }, { lengthFt: 10, breadthFt: 10 }],
    flooring: ['vitrified_tiles', 'wooden'],
    otherRooms: ['pooja', 'study'],
    overlooking: ['park', 'main_road'],
    coveredParking: 1,
    openParking: 2,
    kitchenType: 'modular',
    currentCondition: 'vacant',
    isUnderLoan: false,
    hasSimilarUnits: true,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.deepEqual(shown.bedroomSizes, [{ lengthFt: 12, breadthFt: 11 }, { lengthFt: 10, breadthFt: 10 }]);
  assert.deepEqual(shown.flooring, ['vitrified_tiles', 'wooden']);
  assert.deepEqual(shown.otherRooms, ['pooja', 'study']);
  assert.deepEqual(shown.overlooking, ['park', 'main_road']);
  assert.equal(shown.coveredParking, 1);
  assert.equal(shown.openParking, 2);
  assert.equal(shown.kitchenType, 'modular');
  assert.equal(shown.currentCondition, 'vacant');
  assert.equal(shown.isUnderLoan, false);
  assert.equal(shown.hasSimilarUnits, true);
});

test('a sale says how its price reads, what it includes and what it could earn', async () => {
  const { estate, sale } = await setup();
  const listing = await sale({
    priceDisplay: 'onwards',
    priceIncludes: ['plc', 'car_parking'],
    maintenancePaise: 3_000_00,
    maintenancePeriod: 'quarterly',
    membershipChargePaise: 50_000_00,
    expectedRentalPaise: 22_000_00,
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.priceDisplay, 'onwards');
  assert.deepEqual(shown.priceIncludes, ['plc', 'car_parking']);
  assert.equal(shown.maintenancePeriod, 'quarterly');
  assert.equal(shown.membershipChargePaise, 50_000_00);
  assert.equal(shown.expectedRentalPaise, 22_000_00);
});

test('a rental says which charges and offers come with it', async () => {
  const { estate, rental } = await setup();
  const listing = await rental({
    isDepositNegotiable: true,
    utilitiesIncluded: ['water'],
    parkingCharges: 'separate',
    paintingCharges: 'one_month',
    rentOffers: ['free_rental_agreement', 'zero_brokerage'],
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.isDepositNegotiable, true);
  assert.deepEqual(shown.utilitiesIncluded, ['water']);
  assert.equal(shown.parkingCharges, 'separate');
  assert.equal(shown.paintingCharges, 'one_month');
  assert.deepEqual(shown.rentOffers, ['free_rental_agreement', 'zero_brokerage']);
});

test('sale-only and rent-only terms are refused on the other purpose', async () => {
  const { sale, rental } = await setup();
  await assert.rejects(rental({ expectedRentalPaise: 20_000_00 }), { code: 'SALE_TERMS_FOR_SALE_ONLY' });
  await assert.rejects(rental({ priceIncludes: ['plc'] }), { code: 'SALE_TERMS_FOR_SALE_ONLY' });
  await assert.rejects(sale({ rentOffers: ['zero_brokerage'] }), { code: 'RENT_TERMS_FOR_RENT_ONLY' });
  await assert.rejects(sale({ isDepositNegotiable: true }), { code: 'RENT_TERMS_FOR_RENT_ONLY' });
  await assert.rejects(sale({ paintingCharges: 'none' }), { code: 'RENT_TERMS_FOR_RENT_ONLY' });
});

test('brokerage is an agent term; turning brokers away is an owner choice', async () => {
  const { pg, estate, sale } = await setup();
  await assert.rejects(sale({ brokerageBp: 100 }), { code: 'BROKERAGE_FOR_AGENTS_ONLY' });
  await assert.rejects(sale({ relationship: 'authorized_agent', noBrokerResponses: true }), {
    code: 'NO_BROKERS_FOR_OWNERS_ONLY',
  });

  const agentListing = await sale({ relationship: 'authorized_agent', brokerageBp: 150 });
  const ownerListing = await sale({ noBrokerResponses: true });
  // An agent's listing waits for an admin; let it through.
  await pg.query(`update estate.listings set status = 'published', published_at = now() where id = $1 and status = 'pending_review'`, [agentListing.id]);

  assert.equal((await estate.findPublic(agentListing.listingCode)).brokerageBp, 150);
  const { rows } = await pg.query<{ no_broker_responses: boolean }>(
    `select no_broker_responses from estate.listings where id = $1`,
    [ownerListing.id],
  );
  assert.equal(rows[0]!.no_broker_responses, true);
  assert.equal('noBrokerResponses' in (await estate.findPublic(ownerListing.listingCode)), false);
});

test('an owner can correct the new details later, and the purpose rules still hold', async () => {
  const { owner, estate, rental } = await setup();
  const listing = await rental({ rentOffers: ['free_painting'] });

  await estate.update(listing.id, owner, { flooring: ['marble'], openParking: 1 } as never);
  await assert.rejects(estate.update(listing.id, owner, { expectedRentalPaise: 1_00 } as never), {
    code: 'SALE_TERMS_FOR_SALE_ONLY',
  });

  const shown = await estate.findPublic(listing.listingCode);
  assert.deepEqual(shown.flooring, ['marble']);
  assert.equal(shown.openParking, 1);
  assert.deepEqual(shown.rentOffers, ['free_painting']);
});
