import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { GeoRepository } from './geo.repository.js';
import { GeoService } from './geo.service.js';

/** The location picker's search, with districts and areas spelt as India Post spells them. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(pg), { migrationsFolder });
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, latitude, longitude, localities) values
       ('110001', 'New Delhi', 'Delhi', 28.63, 77.21, array['Connaught Place']),
       ('110092', 'East', 'Delhi', 28.63, 77.30, array['Shakarpur']),
       ('122001', 'Gurugram', 'Haryana', 28.45, 77.02, array['Gurgaon']),
       ('201301', 'Gautam Buddha Nagar', 'Uttar Pradesh', 28.58, 77.32, array['Noida', 'Sec 16 Noida']),
       ('380001', 'Ahmadabad', 'Gujarat', 23.02, 72.58, array['Ahmedabad']),
       ('400001', 'Mumbai', 'Maharashtra', 18.93, 72.83, array['Mumbai']),
       ('400053', 'Mumbai Suburban', 'Maharashtra', 19.12, 72.84, array['Andheri', 'Azad Nagar']),
       ('400703', 'Thane', 'Maharashtra', 19.07, 73.00, array['Vashi']),
       ('410301', 'Pune', 'Maharashtra', 18.75, 73.37, array['Khandala']),
       ('411001', 'Pune', 'Maharashtra', 18.52, 73.87, array['Pune', 'Ghorpuri Bazar']),
       ('411057', 'Pune', 'Maharashtra', 18.60, 73.73, array['Wakad']),
       ('530001', 'Visakhapatanam', 'Andhra Pradesh', 17.69, 83.29, array['Visakhapatnam']),
       ('560001', 'Bengaluru Urban', 'Karnataka', 12.97, 77.59, array['Bengaluru']),
       ('562123', 'Bengaluru Rural', 'Karnataka', 13.09, 77.39, array['Budihal']),
       ('570001', 'Mysuru', 'Karnataka', 12.30, 76.65, array['Mysuru']),
       ('580001', 'Dharwad', 'Karnataka', 15.45, 75.00, array['Dharwad']),
       ('580020', 'Dharwad', 'Karnataka', 15.36, 75.12, array['Hubballi', 'Hubballi Sarafkatta']),
       ('586101', 'Vijayapura', 'Karnataka', 16.83, 75.71, array['Vijayapura']),
       ('590001', 'Belagavi', 'Karnataka', 15.85, 74.50, array['Belagavi']),
       ('612906', 'Kozhikode', 'Kerala', 11.00, 79.40, array['Udayarpalayam']),
       ('673001', 'Kozhikode', 'Kerala', 11.25, 75.77, array['Calicut']),
       ('673004', 'Kozhikode', 'Kerala', 11.26, 75.79, array['Puthiyara']),
       ('682001', 'Ernakulam', 'Kerala', 9.96, 76.24, array['Kochi'])`,
  );
  return { pg, geo: new GeoService(new GeoRepository(drizzle(pg) as never)) };
}

test('everyday city names and old spellings lead to the pincode of that city', async () => {
  const { geo } = await setup();

  for (const [typed, pincode, district] of [
    ['Bangalore', '560001', 'Bengaluru Urban'],
    ['Bengaluru', '560001', 'Bengaluru Urban'],
    ['hubballi', '580020', 'Dharwad'],
    ['Hubli', '580020', 'Dharwad'],
    ['Huballi', '580020', 'Dharwad'],
    ['Ahmedabad', '380001', 'Ahmadabad'],
    ['Delhi', '110001', 'New Delhi'],
    ['Gurgaon', '122001', 'Gurugram'],
    ['Noida', '201301', 'Gautam Buddha Nagar'],
    ['Navi Mumbai', '400703', 'Thane'],
    ['Mysore', '570001', 'Mysuru'],
    ['Belgaum', '590001', 'Belagavi'],
    ['Bombay', '400001', 'Mumbai'],
    ['Vizag', '530001', 'Visakhapatanam'],
    ['Kochi', '682001', 'Ernakulam'],
    ['Calicut', '673001', 'Kozhikode'],
  ] as const) {
    const [first] = await geo.suggest(typed);
    assert.equal(first?.pincode, pincode, typed);
    assert.equal(first.district, district, typed);
  }
});

test('the label names the city people know, and each place is offered once', async () => {
  const { geo } = await setup();

  const labels = async (typed: string) => (await geo.suggest(typed)).map((place) => place.label);
  assert.deepEqual(await labels('Hubli'), ['Hubballi (Dharwad), Karnataka']);
  assert.deepEqual(await labels('Mysore'), ['Mysuru, Karnataka']);
  assert.deepEqual(await labels('Bengaluru'), [
    'Bengaluru (Bengaluru Urban), Karnataka',
    'Bengaluru Rural, Karnataka',
  ]);
});

test('an area inside a city is found by its own name, with its own pincode', async () => {
  const { geo } = await setup();

  const [andheri] = await geo.suggest('andheri');
  assert.equal(andheri?.pincode, '400053');
  assert.equal(andheri.district, 'Mumbai Suburban');
  assert.equal(andheri.label, 'Andheri, Mumbai Suburban, Maharashtra');
});

test('a district stands in with its main pincode, not its lowest one', async () => {
  const { geo } = await setup();

  // 410301 is Khandala, a hill town far from the city of Pune.
  assert.equal((await geo.suggest('Pune'))[0]?.pincode, '411001');
});

test('a wildcard typed in the box is a character, not a match for everything', async () => {
  const { geo } = await setup();

  assert.deepEqual(await geo.suggest('%%'), []);
  assert.deepEqual(await geo.suggest('__'), []);
});

test('"Delhi NCR", the name on the city card, leads to New Delhi, and Delhi is still offered once', async () => {
  const { geo } = await setup();

  for (const typed of ['Delhi NCR', 'ncr', 'New Delhi']) {
    assert.deepEqual(
      (await geo.suggest(typed)).map((place) => `${place.label} ${place.pincode}`),
      ['New Delhi, Delhi 110001'],
      typed,
    );
  }
  assert.equal((await geo.suggest('Delhi')).filter((place) => place.pincode === '110001').length, 1);
});

test('a city whose pincode is not loaded is left out rather than offered broken', async () => {
  const { pg, geo } = await setup();
  await pg.query(`delete from geo.pincodes where pincode = '570001'`);

  assert.deepEqual(await geo.suggest('Mysore'), []);
});

test('a picked place carries the everyday name it was picked by, beside its district', async () => {
  const { geo } = await setup();

  for (const [typed, city] of [
    ['Noida', 'Noida'],
    ['Bangalore', 'Bengaluru'],
    ['Hubli', 'Hubballi'],
    ['Bijapur', 'Vijayapura'],
    ['Andheri', 'Mumbai'],
    // Nobody picked a town here: the district keeps its name, in the everyday spelling.
    ['Gautam', 'Gautam Buddha Nagar'],
    ['Dharwad', 'Dharwad'],
    ['Bengaluru Urban', 'Bengaluru'],
    ['201301', 'Noida'],
  ] as const) {
    assert.equal((await geo.suggest(typed))[0]?.city, city, typed);
  }
  assert.equal((await geo.suggest('201301'))[0]?.label, '201301 — Noida, Uttar Pradesh');
});
