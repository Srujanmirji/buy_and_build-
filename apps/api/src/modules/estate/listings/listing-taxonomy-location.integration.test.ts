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
 * The property onboarding spec (best of six platforms), part 1a: the types
 * and terms every platform asks first, and where exactly the property is.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000510') returning id`);
  const owner = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (details: Record<string, unknown> = {}) =>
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
  return { pg, estate, post };
}

test('independent house, duplex and penthouse are kinds of property of their own', async () => {
  const { estate, post } = await setup();
  for (const propertyType of ['independent_house', 'duplex', 'penthouse']) {
    const listing = await post({ propertyType });
    assert.equal((await estate.findPublic(listing.listingCode)).propertyType, propertyType);
  }
});

test('a sale says new or resale and the unit its area was given in', async () => {
  const { estate, post } = await setup();
  const listing = await post({ transactionType: 'resale', areaUnit: 'sqyd', builtUpAreaSqft: 1_800 });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.transactionType, 'resale');
  assert.equal(shown.areaUnit, 'sqyd');
});

test('a rental says rent or lease and whether the home is let whole or shared', async () => {
  const { estate, post } = await setup();
  const listing = await post({
    purpose: 'rent',
    salePricePaise: undefined,
    monthlyRentPaise: 18_000_00,
    rentMode: 'lease',
    occupancy: 'sharing',
  });

  const shown = await estate.findPublic(listing.listingCode);

  assert.equal(shown.rentMode, 'lease');
  assert.equal(shown.occupancy, 'sharing');
});

test('terms that belong to the other purpose are refused', async () => {
  const { post } = await setup();
  await assert.rejects(
    post({ purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 18_000_00, transactionType: 'new' }),
    { code: 'TRANSACTION_FOR_SALE_ONLY' },
  );
  await assert.rejects(post({ rentMode: 'rent' }), { code: 'RENT_TERMS_FOR_RENT_ONLY' });
  await assert.rejects(post({ occupancy: 'whole' }), { code: 'RENT_TERMS_FOR_RENT_ONLY' });
});

test('the public sees the street-level place, never the flat number or the written address', async () => {
  const { pg, estate, post } = await setup();
  const listing = await post({
    subLocality: 'Shirur Park',
    landmark: 'Near the water tank',
    towerName: 'Tower B',
    projectName: 'Lake View Residency',
    directions: 'Second left after the temple',
    unitNoPrivate: 'B-402',
    exactAddressPrivate: '402, Tower B, Lake View Residency, Shirur Park',
  });

  const shown = await estate.findPublic(listing.listingCode);
  const { items } = await estate.search({ city: 'Hubballi' } as never);
  const found = items.find((item) => item.listingCode === listing.listingCode);

  assert.equal(shown.subLocality, 'Shirur Park');
  assert.equal(shown.landmark, 'Near the water tank');
  assert.equal(shown.towerName, 'Tower B');
  assert.equal(shown.projectName, 'Lake View Residency');
  assert.equal(shown.directions, 'Second left after the temple');
  for (const publicView of [shown, found]) {
    const text = JSON.stringify(publicView);
    assert.ok(!text.includes('B-402'), 'the flat number stays private');
    assert.ok(!text.includes('402, Tower B'), 'the written address stays private');
  }
  const { rows } = await pg.query<{ unit_no_private: string; exact_address_private: string }>(
    `select unit_no_private, exact_address_private from estate.listings where id = $1`,
    [listing.id],
  );
  assert.equal(rows[0]!.unit_no_private, 'B-402');
  assert.equal(rows[0]!.exact_address_private, '402, Tower B, Lake View Residency, Shirur Park');
});

test('an owner can correct the new details later', async () => {
  const { pg, estate, post } = await setup();
  const listing = await post({ transactionType: 'new' });
  const { rows } = await pg.query<{ posted_by_user_id: string }>(
    `select posted_by_user_id from estate.listings where id = $1`,
    [listing.id],
  );

  await estate.update(listing.id, rows[0]!.posted_by_user_id, {
    transactionType: 'resale',
    areaUnit: 'bigha',
    subLocality: 'Keshwapur',
  } as never);

  const shown = await estate.findPublic(listing.listingCode);
  assert.equal(shown.transactionType, 'resale');
  assert.equal(shown.areaUnit, 'bigha');
  assert.equal(shown.subLocality, 'Keshwapur');
});
