import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { zListingSearchResult, zPublicListing } from '@buybuild/contracts/schemas';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** A PG: saved with its rooms, priced at its cheapest bed, and found by its own filters. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000401') returning id`);
  const estate = new EstateService(new EstateRepository(db as never));
  const base = {
    purpose: 'rent',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
  };
  const postPg = (title: string, extra: Record<string, unknown>) =>
    estate.submit({ ...base, title, propertyType: 'pg', ...extra } as never, rows[0]!.id);
  const postFlat = (title: string) =>
    estate.submit({ ...base, title, propertyType: 'apartment', monthlyRentPaise: 15_000_00 } as never, rows[0]!.id);
  const titles = async (filters: Parameters<EstateService['search']>[0]) =>
    (await estate.search({ city: 'Hubballi', ...filters })).items.map((item) => item.title).sort();
  return { estate, postPg, postFlat, titles, pg };
}

test('a PG is stored with its rooms and listed at its cheapest bed', async () => {
  const { estate, postPg } = await setup();
  const listing = await postPg('Sai Ladies PG', {
    pgFor: 'women',
    meals: ['breakfast', 'dinner'],
    gateClosesAt: '22:30',
    pgRoomOptions: [
      { sharing: 1, rentPaise: 9_000_00, hasAttachedBath: true },
      { sharing: 2, rentPaise: 6_500_00, bedsAvailable: 3 },
    ],
  });
  const found = await estate.findPublic(listing.listingCode);
  assert.equal(found.monthlyRentPaise, 6_500_00);
  assert.equal(found.pgFor, 'women');
  assert.deepEqual(found.meals, ['breakfast', 'dinner']);
  assert.equal(found.gateClosesAt, '22:30');
  assert.equal(found.pgRoomOptions?.length, 2);
});

test('the PG filters find PGs by who they take, food and sharing', async () => {
  const { postPg, postFlat, titles } = await setup();
  await postPg('Women, food, twin', { pgFor: 'women', meals: ['dinner'], pgRoomOptions: [{ sharing: 2, rentPaise: 6_000_00 }] });
  await postPg('Anyone, no food, single', { pgFor: 'anyone', pgRoomOptions: [{ sharing: 1, rentPaise: 8_000_00 }] });
  await postPg('Men, triple', { pgFor: 'men', pgRoomOptions: [{ sharing: 3, rentPaise: 4_000_00 }] });
  await postFlat('A flat');

  assert.deepEqual(await titles({ propertyType: ['pg'], pgFor: 'women' }), ['Anyone, no food, single', 'Women, food, twin']);
  assert.deepEqual(await titles({ propertyType: ['pg'], food: true }), ['Women, food, twin']);
  assert.deepEqual(await titles({ propertyType: ['pg'], sharing: [1, 3] }), ['Anyone, no food, single', 'Men, triple']);
});

test('the database refuses a PG with no rooms, even past the service', async () => {
  const { pg, postFlat } = await setup();
  const flat = await postFlat('A flat');
  await assert.rejects(
    () => pg.query(`update estate.listings set property_type = 'pg', pg_for = 'men' where id = $1`, [flat.id]),
    /listings_pg_shape_check/,
  );
});

test('what the website receives matches the contract, for a flat and a PG alike', async () => {
  // A null where the contract allows only a value broke every listings page once.
  const { estate, postPg, postFlat } = await setup();
  const pg = await postPg('Contract PG', { pgFor: 'anyone', pgRoomOptions: [{ sharing: 2, rentPaise: 6_000_00 }] });
  const flat = await postFlat('Contract flat');

  const results = await estate.search({ city: 'Hubballi' });
  assert.deepEqual(zListingSearchResult.safeParse(results).error?.issues ?? [], []);
  for (const listing of [pg, flat]) {
    const page = await estate.findPublic(listing.listingCode);
    assert.deepEqual(zPublicListing.safeParse(page).error?.issues ?? [], [], listing.title);
  }
});
