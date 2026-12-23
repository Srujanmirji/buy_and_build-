import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';

import type { SubmitListingRequest } from '@buybuild/contracts/types';

import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { PlacesRepository } from './places.repository.js';
import { createPlacesRouter } from './places.routes.js';
import { PlacesService } from './places.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * City and locality pages, against real Postgres — the grouping, the medians
 * and the thresholds are all SQL, so that is where they have to be tested.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000200') returning id`,
  );
  const poster = rows[0]!.id;

  const estate = new EstateService(new EstateRepository(db as never));
  const places = new PlacesService(new PlacesRepository(db as never));

  const post = (overrides: Partial<SubmitListingRequest> = {}) =>
    estate.submit(
      {
        title: 'A flat',
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 5_000_000_000,
        ...overrides,
      },
      poster,
    );

  return { pg, estate, places, post, poster };
}

test('a place with too few listings has no page, rather than a thin one', async () => {
  const { places, post } = await setup();

  await post();
  await post();
  await assert.rejects(() => places.city('hubballi'), /No page for that place/);

  await post();
  const city = await places.city('hubballi');
  assert.equal(city.total, 3);
  assert.equal(city.listings.length, 3);
});

test('spellings that differ only in case and spacing are one place', async () => {
  const { places, post } = await setup();

  await post({ city: 'Hubballi' });
  await post({ city: 'Hubballi' });
  await post({ city: ' HUBBALLI ' });

  const city = await places.city('hubballi');
  assert.equal(city.total, 3);
  assert.equal(city.city, 'Hubballi', 'the name most sellers used');
});

test('the price per square foot is a median of real sales, and only when there are enough', async () => {
  const { places, post } = await setup();

  // ₹50L / 1000 sq ft = ₹5,000; ₹80L / 1000 = ₹8,000; ₹4Cr / 1000 = ₹40,000.
  await post({ salePricePaise: 5_000_000_00, builtUpAreaSqft: 1000 });
  await post({ salePricePaise: 8_000_000_00, builtUpAreaSqft: 1000 });

  // Two sales with an area: not enough for a rate.
  await post({ salePricePaise: 9_000_000_00 });
  assert.equal((await places.city('hubballi')).medianPricePerSqftPaise, null);

  // A third — and the outlier bungalow does not drag the median up.
  await post({ salePricePaise: 40_000_000_00, builtUpAreaSqft: 1000 });
  assert.equal((await places.city('hubballi')).medianPricePerSqftPaise, 8_000_00);
});

test('the median rent counts rentals and nothing else', async () => {
  const { places, post } = await setup();

  const rent = (monthlyRentPaise: number) =>
    post({ purpose: 'rent', salePricePaise: undefined, monthlyRentPaise });

  await rent(10_000_00);
  await rent(15_000_00);
  await rent(90_000_00);

  const city = await places.city('hubballi');
  assert.equal(city.rentCount, 3);
  assert.equal(city.saleCount, 0);
  assert.equal(city.medianMonthlyRentPaise, 15_000_00);
});

test('a sold listing leaves the place as it leaves search', async () => {
  const { places, post, estate, poster } = await setup();

  const first = await post();
  await post();
  await post();
  await post();
  assert.equal((await places.city('hubballi')).total, 4);

  await estate.setAvailability(first.id, poster, { isAvailable: false });

  const city = await places.city('hubballi');
  assert.equal(city.total, 3);
  assert.ok(!city.listings.some((listing) => listing.id === first.id));
});

test('a city links the localities that have pages, and only those', async () => {
  const { places, post } = await setup();

  for (let i = 0; i < 3; i += 1) await post({ localityPublic: 'Vidyanagar' });
  for (let i = 0; i < 3; i += 1) await post({ localityPublic: 'Gokul Road' });
  await post({ localityPublic: 'Keshwapur' });

  const city = await places.city('hubballi');
  assert.deepEqual(
    city.localities.map((place) => place.slug).sort(),
    ['gokul-road', 'vidyanagar'],
    'Keshwapur has one listing, so no page to link to',
  );

  await assert.rejects(() => places.locality('hubballi', 'keshwapur'), /No page for that place/);
});

test('a locality page counts its own listings and links its neighbours, not itself', async () => {
  const { places, post } = await setup();

  for (let i = 0; i < 4; i += 1) await post({ localityPublic: 'Vidyanagar' });
  for (let i = 0; i < 3; i += 1) await post({ localityPublic: 'Gokul Road' });

  const vidyanagar = await places.locality('hubballi', 'vidyanagar');
  assert.equal(vidyanagar.locality, 'Vidyanagar');
  assert.equal(vidyanagar.total, 4);
  assert.ok(vidyanagar.listings.every((listing) => listing.localityPublic === 'Vidyanagar'));
  assert.deepEqual(
    vidyanagar.localities.map((place) => place.slug),
    ['gokul-road'],
  );
});

test('the city index lists only cities with pages, busiest first', async () => {
  const { places, post } = await setup();

  for (let i = 0; i < 4; i += 1) await post({ city: 'Hubballi' });
  for (let i = 0; i < 3; i += 1) await post({ city: 'Dharwad', localityPublic: 'Saptapur' });
  await post({ city: 'Belagavi', localityPublic: 'Tilakwadi' });

  assert.deepEqual(await places.cities(), [
    { slug: 'hubballi', name: 'Hubballi', total: 4 },
    { slug: 'dharwad', name: 'Dharwad', total: 3 },
  ]);
});

test('a place page carries no seller detail', async () => {
  const { places, post } = await setup();

  for (let i = 0; i < 3; i += 1) await post();

  const [listing] = (await places.city('hubballi')).listings;
  assert.ok(listing);
  for (const key of ['postedByUserId', 'exactAddressPrivate', 'referralCode', 'phone']) {
    assert.equal(key in listing, false, `${key} must never reach a public page`);
  }
});

test('the sitemap lists published listings and the places that have pages, nothing that 404s', async () => {
  const { places, post, estate, poster } = await setup();

  for (let i = 0; i < 3; i += 1) await post({ localityPublic: 'Vidyanagar' });
  const sold = await post({ localityPublic: 'Keshwapur' });
  await estate.setAvailability(sold.id, poster, { isAvailable: false });
  await post({ city: 'Belagavi', localityPublic: 'Tilakwadi' });

  const sitemap = await places.sitemap();

  // Four live listings; the sold one keeps its page but leaves the sitemap,
  // since the sitemap is for pages worth a crawler's time.
  assert.equal(sitemap.listings.length, 4);
  assert.ok(!sitemap.listings.some((row) => row.listingCode === sold.listingCode));
  assert.ok(sitemap.listings.every((row) => !Number.isNaN(Date.parse(row.updatedAt))));

  // Hubballi and Vidyanagar have pages. Keshwapur (one listing, now sold),
  // Belagavi and Tilakwadi (one each) do not, so they are not listed.
  assert.deepEqual(
    sitemap.places.map((row) => [row.citySlug, row.localitySlug]).sort(),
    [
      ['hubballi', null],
      ['hubballi', 'vidyanagar'],
    ],
  );
});

test('old and new spellings of one city are counted together, on one page', async () => {
  const { places, post } = await setup();

  await post({ city: 'Bangalore' });
  await post({ city: 'Bengaluru' });
  await post({ city: 'Bengaluru Urban' });

  assert.deepEqual(await places.cities(), [{ slug: 'bengaluru', name: 'Bengaluru', total: 3 }]);
  const city = await places.city('bengaluru');
  assert.equal(city.total, 3);
  assert.equal(city.listings.length, 3);
  assert.equal(city.city, 'Bengaluru', 'the shared name, whatever most sellers typed');
  assert.deepEqual(
    (await places.sitemap()).places.map((row) => [row.citySlug, row.localitySlug]),
    [
      ['bengaluru', null],
      ['bengaluru', 'vidyanagar'],
    ],
  );
});

test('an old spelling answers with the page of the city, at its own address', async () => {
  const { places, post } = await setup();
  for (let i = 0; i < 3; i += 1) await post();

  assert.equal((await places.city('hubli')).citySlug, 'hubballi');
  assert.equal((await places.locality('hubli', 'vidyanagar')).citySlug, 'hubballi');
});

test('a town that shares an old name keeps its own page', async () => {
  const { places, post } = await setup();
  for (let i = 0; i < 3; i += 1) await post({ city: 'Vijayapura' });
  for (let i = 0; i < 3; i += 1) await post({ city: 'Bijapur', state: 'Chhattisgarh' });
  await post({ city: 'Bijapur', state: 'Karnataka' });

  assert.equal((await places.city('vijayapura')).total, 4);
  const bijapur = await places.city('bijapur');
  assert.equal(bijapur.total, 3);
  assert.equal(bijapur.city, 'Bijapur');
});

test('a town with too few listings is never answered with another state’s city', async () => {
  const { places, post } = await setup();
  for (let i = 0; i < 3; i += 1) {
    await post({ city: 'Vijayapura' });
    await post({ city: 'Aurangabad', state: 'Maharashtra' });
    await post({ city: 'New Delhi', state: 'Delhi' });
    await post({ city: 'Bengaluru' });
  }
  await post({ city: 'Bijapur', state: 'Chhattisgarh' });

  // Each is a place in another state too: Bijapur, Aurangabad in Bihar, East in Sikkim.
  for (const slug of ['bijapur', 'aurangabad', 'east']) {
    await assert.rejects(() => places.city(slug), /No page for that place/, slug);
    await assert.rejects(() => places.locality(slug, 'vidyanagar'), /No page for that place/, slug);
    const empty = await places.cityOrEmpty(slug);
    assert.deepEqual([empty.citySlug, empty.total, empty.localities], [slug, 0, []]);
  }
  // Names no other place has still lead to the city, districts included.
  assert.equal((await places.city('chhatrapati-sambhajinagar')).total, 3);
  assert.equal((await places.city('delhi')).citySlug, 'new-delhi');
  assert.equal((await places.city('bengaluru-urban')).citySlug, 'bengaluru');
});

test('a city without a page can be answered empty, for a page that only links to it', async () => {
  const { places, post } = await setup();
  await post();

  const empty = await places.cityOrEmpty('hubballi');
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.localities, []);
  assert.deepEqual(empty.listings, []);

  const app = express().use(createPlacesRouter(places));
  app.use(((_error, _request, response, _next) => response.status(404).end()) as express.ErrorRequestHandler);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/places/hubballi`;
    assert.equal((await fetch(`${url}?ifMissing=empty`)).status, 200);
    assert.equal((await fetch(url)).status, 404, 'the app and the page itself still hear there is none');
  } finally {
    server.close();
  }
});
