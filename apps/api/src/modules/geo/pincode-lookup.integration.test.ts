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
import { closeAfterEach } from '../../platform/database/test-databases.js';

/** A pincode lookup names the place and the areas in it, for locality suggestions. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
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

test("a district's areas come nearest first, each once", async () => {
  const { pg, geo } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, latitude, longitude, localities) values
       ('580001', 'DHARWAD', 'KARNATAKA', 15.454, 75.006, array['Dharwad Saptapur', 'Dharwad City']),
       ('580020', 'DHARWAD', 'KARNATAKA', 15.364, 75.124, array['Hubballi Vidyanagar', 'Dharwad City']),
       ('590001', 'BELAGAVI', 'KARNATAKA', 15.850, 74.500, array['Belagavi Fort'])`,
  );

  const nearHubballi = await geo.areas('Dharwad', 15.36, 75.12);
  assert.equal(nearHubballi.district, 'Dharwad');
  assert.deepEqual(nearHubballi.areas, ['Dharwad City', 'Hubballi Vidyanagar', 'Dharwad Saptapur']);

  // Without a point they are alphabetical, and another district never leaks in.
  assert.deepEqual((await geo.areas('dharwad')).areas, [
    'Dharwad City',
    'Dharwad Saptapur',
    'Hubballi Vidyanagar',
  ]);
  await assert.rejects(geo.areas('x'), /district/);
});

test('a pincode is named by its town where the data says so, and by nothing where it does not', async () => {
  const { pg, geo } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, latitude, longitude, localities) values
       ('580020', 'DHARWAD', 'KARNATAKA', 15.36, 75.12, array['Dharwad City', 'Vidyanagar']),
       ('580031', 'DHARWAD', 'KARNATAKA', 15.37, 75.09, array['Hubballi Vidyanagar']),
       ('580001', 'DHARWAD', 'KARNATAKA', 15.45, 75.00, array['Dharwad Saptapur']),
       ('580114', 'DHARWAD', 'KARNATAKA', 15.30, 74.90, array['Kalghatgi', 'Hubli Road']),
       ('580025', 'DHARWAD', 'KARNATAKA', 15.40, 75.05, array['Navanagar Hubli', 'Dharwad Rayapur']),
       ('201304', 'GAUTAM BUDDHA NAGAR', 'UTTAR PRADESH', 28.54, 77.39, array['Sec 50 Noida']),
       ('201308', 'GAUTAM BUDDHA NAGAR', 'UTTAR PRADESH', 28.46, 77.50, array['Greater Noida Alpha']),
       ('203207', 'GAUTAM BUDDHA NAGAR', 'UTTAR PRADESH', 28.55, 77.55, array['Dadri']),
       ('560066', 'BENGALURU URBAN', 'KARNATAKA', 12.97, 77.75, array['Whitefield']),
       ('110092', 'EAST', 'DELHI', 28.63, 77.30, array['Shakarpur']),
       ('494444', 'BIJAPUR', 'CHHATTISGARH', 18.79, 80.81, array['Bijapur']),
       ('686691', 'ERNAKULAM', 'KERALA', 10.06, 76.63, array['Kothamangalam SO Ernakulam']),
       ('682018', 'ERNAKULAM', 'KERALA', 9.99, 76.28, array['Ernakulam North']),
       ('500072', 'MEDCHAL MALKAJGIRI', 'TELANGANA', 17.49, 78.40, array['Kukatpally']),
       ('500074', 'RANGA REDDY', 'TELANGANA', 17.34, 78.55, array['Lal Bahadurnagar']),
       ('501401', 'MEDCHAL MALKAJGIRI', 'TELANGANA', 17.62, 78.48, array['Girmapur'])`,
  );

  for (const [pincode, city] of [
    ['580020', 'Hubballi'],
    ['580031', 'Hubballi'],
    ['580001', undefined],
    ['580114', undefined],
    ['580025', undefined],
    ['201304', 'Noida'],
    ['201308', 'Greater Noida'],
    ['203207', undefined],
    ['560066', 'Bengaluru'],
    ['110092', 'New Delhi'],
    ['494444', undefined],
    ['686691', undefined],
    ['682018', 'Kochi'],
    ['500072', 'Hyderabad'],
    ['500074', 'Hyderabad'],
    ['501401', undefined],
  ] as const) {
    assert.equal((await geo.lookupPincode(pincode)).city, city, pincode);
  }
  assert.equal((await geo.nearest(28.54, 77.39)).city, 'Noida');
});

test('a pincode India Post gives no district takes the one of its nearest neighbour', async () => {
  const { pg, geo } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, latitude, longitude, localities) values
       ('201319', 'NA', 'NA', 28.530, 77.390, array['NDC NEPZ']),
       ('201304', 'GAUTAM BUDDHA NAGAR', 'UTTAR PRADESH', 28.540, 77.395, array['Sec 50 Noida']),
       ('473106', 'NA', 'NA', null, null, array['Fatehgarh'])`,
  );

  assert.equal((await geo.nearest(28.53, 77.39)).pincode, '201304');
  const place = await geo.lookupPincode('201319');
  assert.deepEqual(
    [place.pincode, place.district, place.state, place.localities],
    ['201319', 'Gautam Buddha Nagar', 'Uttar Pradesh', ['NDC NEPZ']],
  );
  assert.equal((await geo.suggest('201319'))[0]?.label, '201319 — Gautam Buddha Nagar, Uttar Pradesh');
  await assert.rejects(geo.lookupPincode('473106'), /recognise/);
  for (const typed of ['NDC', 'Fatehgarh']) assert.deepEqual(await geo.suggest(typed), [], typed);
  // "Na" still finds the "Nagar" in a real district's name.
  assert.deepEqual((await geo.suggest('Na')).map((found) => found.district), ['Gautam Buddha Nagar']);
});

test('the city somebody picked names their pincode in it, unless its areas are in another town', async () => {
  const { pg, geo } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, localities) values
       ('580001', 'Dharwad', 'Karnataka', array['Dharwad Saptapur']),
       ('580114', 'Dharwad', 'Karnataka', array['Kalghatgi']),
       ('411045', 'Pune', 'Maharashtra', array['Baner']),
       ('500072', 'Medchal Malkajgiri', 'Telangana', array['Kukatpally'])`,
  );

  assert.equal((await geo.lookupPincode('580114', 'Hubballi')).city, 'Hubballi');
  assert.equal((await geo.lookupPincode('500072', 'Hyderabad')).city, 'Hyderabad');
  assert.equal((await geo.lookupPincode('580001', 'Hubballi')).city, undefined);
  assert.equal((await geo.lookupPincode('411045', 'Hubballi')).city, undefined, 'a pincode somewhere else');
});
