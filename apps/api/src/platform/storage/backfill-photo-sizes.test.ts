import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import sharp from 'sharp';

import { backfillPhotoSizes } from './backfill-photo-sizes.js';
import { StorageService } from './storage.service.js';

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
