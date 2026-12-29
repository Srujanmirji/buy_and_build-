import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import sharp from 'sharp';

import { seed } from '../../test-support/whole-app.js';
import { closeAfterEach } from '../database/test-databases.js';
import { backfillPhotoSizes, SIZED_PICTURES } from './backfill-photo-sizes.js';
import { StorageService } from './storage.service.js';

const track = closeAfterEach();

async function setup() {
  const storage = new StorageService(await mkdtemp(path.join(tmpdir(), 'bnb-backfill-')));
  const photo = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#ab8' } })
    .jpeg()
    .toBuffer();
  const real = await storage.save('listings', photo, 'image/jpeg');
  const broken = await storage.save('listings', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg');
  return { storage, real, broken };
}

test('photos without copies get them; a dry run only counts', async () => {
  const { storage, real, broken } = await setup();

  const dry = await backfillPhotoSizes([real.key, broken.key], storage, true);
  assert.deepEqual(dry.made, [real.key]);
  assert.equal(await storage.readSized(real.key, 480), null);

  const report = await backfillPhotoSizes([real.key, broken.key], storage, false);
  assert.deepEqual(report.made, [real.key]);
  assert.deepEqual(report.unreadable, [broken.key]);
  assert.ok(await storage.readSized(real.key, 480));
  assert.ok(await storage.readSized(real.key, 1600));
});

test('running it again skips what is done', async () => {
  const { storage, real } = await setup();
  await backfillPhotoSizes([real.key], storage, false);

  const again = await backfillPhotoSizes([real.key], storage, false);
  assert.deepEqual(again.made, []);
  assert.equal(again.alreadyDone, 1);
});

test('a key whose original is missing is reported, not fatal', async () => {
  const { storage } = await setup();

  const report = await backfillPhotoSizes(['listings/00000000-0000-4000-8000-000000000000.jpg'], storage, false);
  assert.equal(report.failed.length, 1);
});

test('it covers listing, project and portfolio pictures, and only the ones stored here', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(pg), {
    migrationsFolder: fileURLToPath(new URL('../../../db/migrations', import.meta.url)),
  });
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-backfill-'));
  await seed(pg, root);
  await pg.query(
    `insert into trades.professional_portfolio (provider_id, title, description, image_url, category, year, city)
     select provider_id, 'Elsewhere', 'Kept on another site', 'https://example.com/image/a.jpg', category, year, city
     from trades.professional_portfolio limit 1`,
  );

  const { rows } = await pg.query<{ storage_key: string }>(SIZED_PICTURES);

  const keys = rows.map((row) => row.storage_key);
  for (const folder of ['listings/', 'projects/', 'professional_portfolio/']) {
    assert.ok(keys.some((key) => key.startsWith(folder)), folder);
  }
  assert.ok(keys.every((key) => /^[a-z_]+\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(key)), keys.join('\n'));
});
