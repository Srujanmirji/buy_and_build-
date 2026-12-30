import assert from 'node:assert/strict';
import test from 'node:test';

test('the photo queue is shared out between the API processes', async () => {
  // Read when the module loads, so set before it is imported.
  process.env.WEB_CONCURRENCY = '16';
  const { makePhotoSizes } = await import('./photo-sizes.js');

  // One at a time and two in line in each of 16 processes: a fourth is refused.
  const results = await Promise.allSettled(
    Array.from({ length: 4 }, () => makePhotoSizes(Buffer.from('not a photo'))),
  );
  const codes = results.map((result) => result.status === 'rejected' && result.reason.code);

  assert.deepEqual(codes, [
    'PHOTO_UNREADABLE',
    'PHOTO_UNREADABLE',
    'PHOTO_UNREADABLE',
    'UPLOADS_BUSY',
  ]);
});
