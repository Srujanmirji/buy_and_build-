import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { GeoRepository } from './geo.repository.js';
import { GeoService } from './geo.service.js';

/** A pincode lookup names the place and the areas in it, for locality suggestions. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

async function setup() {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });
  const geo = new GeoService(new GeoRepository(drizzle(pg) as never));
  return { pg, geo };
}

test('a pincode lookup lists the areas that pincode covers', async () => {
  const { pg, geo } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, localities)
     values ('580031', 'DHARWAD', 'KARNATAKA', array['Gokul Road', 'Vidyanagar'])`,
  );

  const place = await geo.lookupPincode('580031');

  assert.equal(place.district, 'Dharwad');
  assert.deepEqual(place.localities, ['Gokul Road', 'Vidyanagar']);
});

test('a pincode loaded before localities existed answers with none, not an error', async () => {
  const { pg, geo } = await setup();
  await pg.query(`insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`);

  assert.deepEqual((await geo.lookupPincode('580020')).localities, []);
});
