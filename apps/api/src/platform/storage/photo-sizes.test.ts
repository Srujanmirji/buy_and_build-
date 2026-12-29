import assert from 'node:assert/strict';
import test from 'node:test';

import sharp from 'sharp';

import { claimedPng } from '../../test-support/claimed-png.js';
import { MAX_PHOTO_PIXELS, MAX_PHOTO_SIDE, PHOTO_WIDTHS, makePhotoSizes } from './photo-sizes.js';

const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#7a9' } }).jpeg().toBuffer();

test('a large photo gets a WebP copy at each width, keeping its shape', async () => {
  const sizes = await makePhotoSizes(await photo(3000, 2000));

  assert.deepEqual(sizes.map((size) => size.width), [...PHOTO_WIDTHS]);
  for (const size of sizes) {
    const meta = await sharp(size.bytes).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, size.width);
    assert.equal(meta.height, Math.round((size.width * 2000) / 3000));
  }
});

test('a burst of photos past the line is asked to try again, and the rest are all resized', async () => {
  const bytes = await photo(40, 30);

  const answers = await Promise.allSettled(Array.from({ length: 27 }, () => makePhotoSizes(bytes)));

  assert.equal(answers.filter((answer) => answer.status === 'fulfilled').length, 26);
  assert.equal(answers[26]!.status, 'rejected');
  assert.equal((await makePhotoSizes(bytes)).length, PHOTO_WIDTHS.length);
});

test('a small photo is never enlarged', async () => {
  const sizes = await makePhotoSizes(await photo(400, 300));

  for (const size of sizes) assert.equal((await sharp(size.bytes).metadata()).width, 400);
});

test('the copies carry no metadata, GPS above all', async () => {
  const tagged = await sharp(await photo(800, 600))
    .withExif({ IFD3: { GPSLatitude: '15/1 25/1 0/1', GPSLatitudeRef: 'N' } })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(tagged).metadata()).exif);

  for (const size of await makePhotoSizes(tagged)) {
    assert.equal((await sharp(size.bytes).metadata()).exif, undefined);
  }
});

test('bytes that are not a picture are refused', async () => {
  await assert.rejects(() => makePhotoSizes(Buffer.from('not an image')), { code: 'PHOTO_UNREADABLE' });
});

test('a photo over the pixel limit is refused before it is decoded', async () => {
  const side = Math.ceil(Math.sqrt(MAX_PHOTO_PIXELS)) + 1;
  const started = Date.now();
  await assert.rejects(() => makePhotoSizes(claimedPng(side, side)), { code: 'PHOTO_TOO_LARGE', statusCode: 400 });
  // Far beyond sharp's own default limit too, where it used to fail as "unreadable".
  await assert.rejects(() => makePhotoSizes(claimedPng(20_000, 20_000)), { code: 'PHOTO_TOO_LARGE' });
  assert.ok(Date.now() - started < 2_000, 'refused from the header, not after decoding');
});

test('a photo too long on one side is refused, however few pixels it has', async () => {
  await assert.rejects(() => makePhotoSizes(claimedPng(MAX_PHOTO_SIDE + 1, 10)), { code: 'PHOTO_TOO_LARGE' });
  await assert.rejects(() => makePhotoSizes(claimedPng(10, MAX_PHOTO_SIDE + 1)), { code: 'PHOTO_TOO_LARGE' });
});
