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
import { ListingReportsRepository } from '../reports/listing-reports.repository.js';
import { ListingReportsService } from '../reports/listing-reports.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

/** A live owner listing on a service that reports which listing codes it purged from the cache. */
async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = async (phone: string) =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [phone])).rows[0]!.id;
  const owner = await user('+919800000601');
  const admin = await user('+919800000602');
  const forgotten: string[] = [];
  const estate = new EstateService(
    new EstateRepository(db as never),
    undefined,
    undefined,
    undefined,
    { remove: async () => undefined },
    undefined,
    undefined,
    undefined,
    async (listingCode) => void forgotten.push(listingCode),
  );
  const listing = await estate.submit(
    {
      title: 'Flat with a cached page',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      monthlyRentPaise: 15_000_00,
    } as never,
    owner,
  );
  assert.equal(listing.status, 'published');
  const reports = new ListingReportsService(
    new ListingReportsRepository(db as never),
    undefined,
    undefined,
    async (listingCode) => void forgotten.push(listingCode),
  );
  const reporters = [
    await user('+919800000603'),
    await user('+919800000604'),
    await user('+919800000605'),
  ];
  return { estate, reports, reporters, listing, owner, admin, forgotten };
}

test('pausing and resuming purge the cached public copies', async () => {
  const { estate, listing, owner, forgotten } = await setup();

  await estate.setPaused(listing.id, owner, { isPaused: true });
  await estate.setPaused(listing.id, owner, { isPaused: false });

  assert.deepEqual(forgotten, [listing.listingCode, listing.listingCode]);
});

test('an edit purges the cached public copies', async () => {
  const { estate, listing, owner, forgotten } = await setup();

  await estate.update(listing.id, owner, { monthlyRentPaise: 16_000_00 });

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('marking it sold purges the cached public copies', async () => {
  const { estate, listing, owner, forgotten } = await setup();

  await estate.setAvailability(listing.id, owner, { isAvailable: false });

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('an admin take-down purges the cached public copies', async () => {
  const { estate, listing, admin, forgotten } = await setup();

  await estate.takeDown(listing.id, { reason: 'Photos belong to another property.' }, admin);

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('deleting it purges the cached public copies', async () => {
  const { estate, listing, owner, forgotten } = await setup();

  await estate.deleteOwned(listing.id, owner);

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('a refused change purges nothing', async () => {
  const { estate, listing, owner, forgotten } = await setup();

  await assert.rejects(() => estate.setPaused(listing.id, owner, { isPaused: false }));

  assert.deepEqual(forgotten, []);
});

test('enough reports to hide it purge the cached public copies, and fewer purge nothing', async () => {
  const { reports, reporters, listing, forgotten } = await setup();

  await reports.report(listing.listingCode, reporters[0]!, { reason: 'wrong_info' });
  await reports.report(listing.listingCode, reporters[1]!, { reason: 'wrong_info' });
  assert.deepEqual(forgotten, []);

  await reports.report(listing.listingCode, reporters[2]!, { reason: 'wrong_info' });
  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('an admin take-down from the reports queue purges the cached public copies', async () => {
  const { reports, reporters, listing, admin, forgotten } = await setup();
  await reports.report(listing.listingCode, reporters[0]!, { reason: 'listed_by_broker' });

  await reports.resolve(
    listing.id,
    { decision: 'take_down', reviewerFeedback: 'Posted by a broker as an owner.' },
    admin,
  );

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('the daily expiry purges the cached public copies of what it expires', async () => {
  const { estate, listing, forgotten } = await setup();
  const daysLater = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  // The reminder first: still live, so nothing is purged.
  assert.equal((await estate.expireStaleListings(daysLater(60))).reminded, 1);
  assert.deepEqual(forgotten, []);
  assert.equal((await estate.expireStaleListings(daysLater(120))).expired, 1);

  assert.deepEqual(forgotten, [listing.listingCode]);
});
