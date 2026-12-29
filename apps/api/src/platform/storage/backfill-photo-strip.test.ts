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
import { restripPhotos, STORED_PICTURES } from './backfill-photo-strip.js';
import { StorageService } from './storage.service.js';

const track = closeAfterEach();

const GPS = Buffer.from('\xa9xyz+12.9716+077.5946/', 'latin1');

async function bytesOf(storage: StorageService, key: string): Promise<Buffer> {
  const file = await storage.read(key);
  const chunks: Buffer[] = [];
  for await (const chunk of file.stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function setup() {
  const storage = new StorageService(await mkdtemp(path.join(tmpdir(), 'bnb-restrip-')));
  const photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#ab8' } })
    .jpeg()
    .toBuffer();
  // Stored by the old stripper: a motion-photo trailer after the picture's end.
  const leaky = await storage.save('listings', Buffer.concat([photo, GPS]), 'image/jpeg');
  const clean = await storage.save('listings', photo, 'image/jpeg');
  const broken = await storage.save('listings', Buffer.from('not a jpeg'), 'image/jpeg');
  return { storage, leaky, clean, broken, photo };
}

test('an original stored with a trailer is rewritten without it; a dry run only counts', async () => {
  const { storage, leaky, clean, broken, photo } = await setup();
  const keys = [leaky.key, clean.key, broken.key];

  const dry = await restripPhotos(keys, storage, true);
  assert.deepEqual(dry.changed.map((file) => file.key), [leaky.key]);
  assert.equal((await bytesOf(storage, leaky.key)).includes(GPS), true);

  const report = await restripPhotos(keys, storage, false);
  assert.deepEqual(report.changed, [{ key: leaky.key, sizeBytes: photo.length }]);
  assert.equal(report.unchanged, 1);
  assert.deepEqual(report.unreadable, [broken.key]);
  assert.deepEqual(await bytesOf(storage, leaky.key), photo);
});

test('running it again changes nothing', async () => {
  const { storage, leaky } = await setup();
  await restripPhotos([leaky.key], storage, false);

  const again = await restripPhotos([leaky.key], storage, false);
  assert.deepEqual(again.changed, []);
  assert.equal(again.unchanged, 1);
});

test('a key whose original is missing is reported, not fatal', async () => {
  const { storage } = await setup();

  const report = await restripPhotos(['listings/00000000-0000-4000-8000-000000000000.jpg'], storage, false);
  assert.equal(report.failed.length, 1);
});

test('it looks at listing photos and service request pictures, and leaves PDFs out', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
  await migrate(drizzle(pg), { migrationsFolder });
  // Its service request already has a PDF attached.
  await seed(pg, await mkdtemp(path.join(tmpdir(), 'bnb-restrip-')));
  await pg.query(
    `insert into trades.service_attachments (request_id, storage_key, file_name)
     select id, 'service_requests/tap.jpg', 'tap.jpg' from trades.service_requests limit 1`,
  );

  const { rows } = await pg.query<{ storage_key: string }>(STORED_PICTURES);

  const keys = rows.map((row) => row.storage_key);
  assert.ok(keys.includes('service_requests/tap.jpg'));
  assert.ok(keys.some((key) => key.startsWith('listings/')));
  assert.equal(keys.some((key) => key.endsWith('.pdf')), false);
});
