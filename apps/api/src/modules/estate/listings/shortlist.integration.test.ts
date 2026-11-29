import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotFoundError } from '../../../platform/http/app-error.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * A buyer saving listings to come back to. Against real migrations, because
 * what matters is the database's part: one save per person per listing, and
 * which saved listings a buyer may still see.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000200;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  const poster = await user();
  const buyer = await user();
  const estate = new EstateService(new EstateRepository(db as never));

  const post = (title: string) =>
    estate.submit(
      {
        title,
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 6_000_000_000,
      },
      poster,
    );

  const setStatus = (listingId: string, status: string) =>
    pg.query('update estate.listings set status = $1 where id = $2', [status, listingId]);

  const savedTitles = async (userId: string) =>
    (await estate.shortlist(userId)).items.map((item) => item.title);

  return { pg, buyer, user, estate, post, setStatus, savedTitles };
}

test('a buyer saves listings and sees them newest first', async () => {
  const { buyer, estate, post, pg, savedTitles } = await setup();
  const first = await post('2 BHK near the bus stand');
  const second = await post('3 BHK by the park');

  await estate.addToShortlist(buyer, first.listingCode);
  // Two saves in one test can share a millisecond; make the order unambiguous.
  await pg.query(`update estate.shortlisted_listings set created_at = now() - interval '1 hour'`);
  await estate.addToShortlist(buyer, second.listingCode);

  assert.deepEqual(await savedTitles(buyer), ['3 BHK by the park', '2 BHK near the bus stand']);
});

test('saving the same listing twice keeps one save', async () => {
  const { buyer, estate, post, pg } = await setup();
  const listing = await post('2 BHK near the bus stand');

  await estate.addToShortlist(buyer, listing.listingCode);
  await estate.addToShortlist(buyer, listing.listingCode);

  const { rows } = await pg.query<{ n: number }>(
    'select count(*)::int as n from estate.shortlisted_listings where user_id = $1',
    [buyer],
  );
  assert.equal(rows[0]!.n, 1);
});

test('removing a save, or one never made, is not an error', async () => {
  const { buyer, estate, post, savedTitles } = await setup();
  const listing = await post('2 BHK near the bus stand');
  await estate.addToShortlist(buyer, listing.listingCode);

  await estate.removeFromShortlist(buyer, listing.listingCode);
  await estate.removeFromShortlist(buyer, listing.listingCode);
  await estate.removeFromShortlist(buyer, 'PROP-NOT-REAL');

  assert.deepEqual(await savedTitles(buyer), []);
});

test('saving a listing nobody can see is a 404', async () => {
  const { buyer, estate, post, setStatus } = await setup();
  const hidden = await post('Taken down');
  await setStatus(hidden.id, 'rejected');

  await assert.rejects(estate.addToShortlist(buyer, 'PROP-NOT-REAL'), NotFoundError);
  await assert.rejects(estate.addToShortlist(buyer, hidden.listingCode), NotFoundError);
});

test('a saved listing that sells stays, marked unavailable; one taken down drops out', async () => {
  const { buyer, estate, post, setStatus } = await setup();
  const sold = await post('Sold flat');
  const removed = await post('Removed flat');
  await estate.addToShortlist(buyer, sold.listingCode);
  await estate.addToShortlist(buyer, removed.listingCode);

  await setStatus(sold.id, 'unavailable');
  await setStatus(removed.id, 'rejected');

  const items = (await estate.shortlist(buyer)).items;
  assert.deepEqual(
    items.map((item) => [item.title, item.isAvailable]),
    [['Sold flat', false]],
  );
});

test('one buyer never sees another buyer’s saves', async () => {
  const { buyer, user, estate, post, savedTitles } = await setup();
  const listing = await post('2 BHK near the bus stand');
  await estate.addToShortlist(buyer, listing.listingCode);

  assert.deepEqual(await savedTitles(await user()), []);
});
