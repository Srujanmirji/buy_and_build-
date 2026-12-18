import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import sharp from 'sharp';

import { restripPhotos } from './backfill-photo-strip.js';
import { StorageService } from './storage.service.js';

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
