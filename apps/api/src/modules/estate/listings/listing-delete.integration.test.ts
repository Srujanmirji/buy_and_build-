import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { StorageService } from '../../../platform/storage/storage.service.js';

/** A poster deletes their listing: everything about it goes, files included. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = async (phone: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [phone],
      )
    ).rows[0]!.id;
  const owner = await user('+919800000501');
  const stranger = await user('+919800000502');
  const removed: string[] = [];
  const audit: unknown[] = [];
  const estate = new EstateService(
    new EstateRepository(db as never),
    { record: async (entry: unknown) => void audit.push(entry) } as never,
    undefined,
    undefined,
    { remove: async (key: string) => void removed.push(key) },
  );
  const listing = await estate.submit(
    {
      title: 'Flat to delete',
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
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key) values ($1, 'photo', '/p', 'listings/a.jpg'), ($1, 'video', '/v', 'listings/b.mp4')`,
    [listing.id],
  );
  await pg.query(`insert into estate.shortlisted_listings (user_id, listing_id) values ($1, $2)`, [
    stranger,
    listing.id,
  ]);
  return { pg, estate, listing, owner, stranger, removed, audit };
}

test('the poster deletes their listing with its photos, video and shortlist entries', async () => {
  const { pg, estate, listing, owner, removed, audit } = await setup();

  await estate.deleteOwned(listing.id, owner);

  const count = async (sql: string) =>
    Number((await pg.query<{ n: number }>(sql, [listing.id])).rows[0]!.n);
  assert.equal(await count(`select count(*)::int as n from estate.listings where id = $1`), 0);
  assert.equal(
    await count(`select count(*)::int as n from estate.listing_media where listing_id = $1`),
    0,
  );
  assert.equal(
    await count(`select count(*)::int as n from estate.shortlisted_listings where listing_id = $1`),
    0,
  );
  assert.deepEqual(removed.sort(), ['listings/a.jpg', 'listings/b.mp4']);
  assert.equal((audit[0] as { action: string }).action, 'listing.deleted_by_poster');
  await assert.rejects(() => estate.findPublic(listing.listingCode), /No such listing/);
});

test('nobody else can delete it, and it stays untouched', async () => {
  const { pg, estate, listing, stranger, removed } = await setup();

  await assert.rejects(() => estate.deleteOwned(listing.id, stranger), /No such listing/);

  assert.equal(
    (await pg.query(`select 1 from estate.listings where id = $1`, [listing.id])).rows.length,
    1,
  );
  assert.deepEqual(removed, []);
});

test('deleting a listing leaves none of its files on disk, smaller photo copies included', async () => {
  const { pg, listing, owner } = await setup();
  const root = await mkdtemp(join(tmpdir(), 'bnb-delete-'));
  const storage = new StorageService(root);
  const estate = new EstateService(
    new EstateRepository(drizzle(pg) as never),
    { record: async () => {} } as never,
    undefined,
    undefined,
    storage,
  );
  const photo = await storage.save('listings', Buffer.from('89504e470d0a1a0a', 'hex'), 'image/png');
  await storage.saveSized(photo.key, 480, Buffer.from('RIFF....WEBP'));
  await storage.saveSized(photo.key, 1600, Buffer.from('RIFF....WEBP'));
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key) values ($1, 'photo', '/p2', $2)`,
    [listing.id, photo.key],
  );
  assert.equal((await readdir(join(root, 'listings'))).length, 3);

  await estate.deleteOwned(listing.id, owner);

  assert.deepEqual(await readdir(join(root, 'listings')), []);
});
