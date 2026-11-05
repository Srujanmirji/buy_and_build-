import assert from 'node:assert/strict';
import test from 'node:test';

import sharp from 'sharp';

import { PHOTO_WIDTHS, makePhotoSizes } from './photo-sizes.js';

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
