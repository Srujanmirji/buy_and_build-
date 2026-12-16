import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { zListingSearchResult } from '@buybuild/contracts/schemas';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { parseSearchQuery } from './search-query.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** The detail filters and the wider free-text search, against real migrations. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const BASE: SubmitListingRequest = {
  title: 'Flat',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  relationship: 'owner',
  salePricePaise: 50_00_000_00,
};

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000041') returning id`,
  );
  const poster = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (overrides: Partial<SubmitListingRequest>) =>
    estate.submit({ ...BASE, ...overrides } as SubmitListingRequest, poster);
  /** Titles matching a raw query string, the way the route reads it. */
  const find = async (query: Record<string, string>) =>
    (await estate.search({ ...parseSearchQuery({ city: 'Hubballi', ...query }) })).items
      .map((item) => item.title)
      .sort();
  return { pg, estate, post, find };
}

test('bathrooms, facing, new/resale, ownership and RERA filter on what the poster said', async () => {
  const { post, find } = await setup();
  await post({ title: 'A', bathrooms: 3, facing: 'east', transactionType: 'new', ownershipType: 'freehold', reraNumber: 'PRM/KA/RERA/1251/308/PR/1' });
  await post({ title: 'B', bathrooms: 1, facing: 'north_east', transactionType: 'resale', ownershipType: 'leasehold' });
  await post({ title: 'C' });

  assert.deepEqual(await find({ minBathrooms: '2' }), ['A']);
  assert.deepEqual(await find({ minBathrooms: '1' }), ['A', 'B']);
  assert.deepEqual(await find({ facing: 'east,north_east' }), ['A', 'B']);
  assert.deepEqual(await find({ facing: 'west' }), []);
  assert.deepEqual(await find({ transactionType: 'resale' }), ['B']);
  assert.deepEqual(await find({ ownership: 'freehold,leasehold' }), ['A', 'B']);
  assert.deepEqual(await find({ reraApproved: 'true' }), ['A']);
  await post({ title: 'Land', propertyType: 'plot', reraApproved: true });
  assert.deepEqual(await find({ reraApproved: 'true' }), ['A', 'Land']);
  assert.deepEqual(await find({ minBathrooms: '2', facing: 'north_east' }), []);
  // A stale value is dropped, not an empty page.
  assert.deepEqual(await find({ facing: 'up' }), ['A', 'B', 'C', 'Land']);
});

test('floor range and age keep only listings that said, within the bound', async () => {
  const { post, find } = await setup();
  await post({ title: 'Ground', propertyFloor: 0, totalFloors: 10, propertyAgeYears: 0 });
  await post({ title: 'Fifth', propertyFloor: 5, totalFloors: 10, propertyAgeYears: 8 });
  await post({ title: 'Silent' });

  assert.deepEqual(await find({ minFloor: '1' }), ['Fifth']);
  assert.deepEqual(await find({ maxFloor: '0' }), ['Ground']);
  assert.deepEqual(await find({ minFloor: '0', maxFloor: '5' }), ['Fifth', 'Ground']);
  assert.deepEqual(await find({ maxAgeYears: '0' }), ['Ground']);
  assert.deepEqual(await find({ maxAgeYears: '10' }), ['Fifth', 'Ground']);
});

test('amenities need all of the keys by default and any one on request', async () => {
  const { post, find } = await setup();
  await post({ title: 'Both', amenities: ['lift', 'gym'] });
  await post({ title: 'Lift', amenities: ['lift'] });
  await post({ title: 'None', amenities: [] });

  assert.deepEqual(await find({ amenities: 'lift,gym' }), ['Both']);
  assert.deepEqual(await find({ amenities: 'lift,gym', amenitiesMatch: 'any' }), ['Both', 'Lift']);
  assert.deepEqual(await find({ amenities: 'lift' }), ['Both', 'Lift']);
  // A malformed key is dropped, not an injection and not an empty page.
  assert.deepEqual(await find({ amenities: "lift'); drop table x;--" }), ['Both', 'Lift', 'None']);
});

test('filters combine with price paging and keep the total right', async () => {
  const { estate, post } = await setup();
  for (let i = 0; i < 5; i += 1) await post({ title: `Home ${i}`, bathrooms: 2, facing: 'east' });
  await post({ title: 'Other', bathrooms: 1, facing: 'east' });

  const page = await estate.search(
    parseSearchQuery({ city: 'Hubballi', minBathrooms: '2', facing: 'east', limit: '2', offset: '2' }),
  );
  assert.equal(page.total, 5);
  assert.equal(page.items.length, 2);
  // What the OpenAPI document promises is what the search returns.
  assert.doesNotThrow(() => zListingSearchResult.parse(page));
  assert.ok(page.items.every((item) => !('exactAddressPrivate' in item) && !('secondaryPhone' in item)));
});

test('free text also finds the project, sub-locality, landmark, PG name and pincode', async () => {
  const { post, find } = await setup();
  await post({ title: 'One', projectName: 'Skyline Heights' });
  await post({ title: 'Two', subLocality: 'Keshwapur' });
  await post({ title: 'Three', landmark: 'Near Unkal Lake' });
  await post({
    title: 'Four', purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 8_000_00,
    propertyType: 'pg', pgName: 'Sai Residency', pgFor: 'anyone', pgRoomOptions: [{ sharing: 2, rentPaise: 8_000_00 }],
  });
  await post({ title: 'Five', towerName: 'Secret Tower', directions: 'Behind the red gate', unitNoPrivate: '404' });

  assert.deepEqual(await find({ q: 'skyline' }), ['One']);
  assert.deepEqual(await find({ q: 'keshwapur' }), ['Two']);
  assert.deepEqual(await find({ q: 'unkal' }), ['Three']);
  assert.deepEqual(await find({ q: 'sai resid' }), ['Four']);
  assert.deepEqual(await find({ q: 'keshwapur, skyline' }), ['One', 'Two']);
  // Private fields are never searchable.
  assert.deepEqual(await find({ q: 'Secret Tower' }), []);
  assert.deepEqual(await find({ q: 'red gate' }), []);
  assert.deepEqual(await find({ q: '404' }), []);
});

test('a six-digit pincode matches exactly and never as a substring', async () => {
  const { pg, post, find } = await setup();
  await pg.exec(`insert into geo.pincodes (pincode, district, state) values ('580021', 'Dharwad', 'Karnataka') on conflict do nothing`);
  await post({ title: 'Pin', pincode: '580021' });
  await post({ title: 'NoPin' });

  assert.deepEqual(await find({ q: '580021' }), ['Pin']);
  assert.deepEqual(await find({ q: '58002' }), []);
});

test('area sorts order by the area minAreaSqft measures, listings without one last', async () => {
  const { estate, post } = await setup();
  await post({ title: 'Big', propertyType: 'plot', plotAreaSqft: 5000 });
  await post({ title: 'Small', propertyType: 'plot', plotAreaSqft: 1200 });
  await post({ title: 'Unmeasured', propertyType: 'plot' });

  const order = async (sort: string) =>
    (await estate.search(parseSearchQuery({ city: 'Hubballi', propertyType: 'plot', sort }))).items.map((i) => i.title);
  assert.deepEqual(await order('area_low_high'), ['Small', 'Big', 'Unmeasured']);
  assert.deepEqual(await order('area_high_low'), ['Big', 'Small', 'Unmeasured']);
});

test('the parser reads the new filters and drops what it does not know', () => {
  const parsed = parseSearchQuery({
    minBathrooms: '3', facing: 'east,sideways', ownership: 'freehold', transactionType: 'new',
    amenities: 'lift,Gym!,gym', amenitiesMatch: 'any', minFloor: '-1', maxFloor: 'x', maxAgeYears: '5', reraApproved: 'true', sort: 'area_high_low',
  });
  assert.equal(parsed.minBathrooms, 3);
  assert.deepEqual(parsed.facing, ['east']);
  assert.deepEqual(parsed.ownership, ['freehold']);
  assert.deepEqual(parsed.amenities, ['lift', 'gym']);
  assert.equal(parsed.amenitiesMatch, 'any');
  assert.equal(parsed.minFloor, -1);
  assert.equal(parsed.maxFloor, undefined);
  assert.equal(parsed.maxAgeYears, 5);
  assert.equal(parsed.reraApproved, true);
  assert.equal(parsed.sort, 'area_high_low');
});

test('an out-of-range age is dropped, not sent to a smallint column', () => {
  assert.equal(parseSearchQuery({ maxAgeYears: '99999' }).maxAgeYears, undefined);
  assert.equal(parseSearchQuery({ maxAgeYears: '200' }).maxAgeYears, 200);
});
