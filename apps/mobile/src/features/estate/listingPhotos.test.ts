import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PHOTOS, photoProblem, withPicked } from './listingPhotos.ts';

test('only the image types and sizes the API takes', () => {
  assert.equal(photoProblem({ mimeType: 'image/jpeg', fileSize: 2_000_000 }), null);
  assert.equal(photoProblem({ mimeType: 'image/png', fileSize: null }), null);
  assert.match(photoProblem({ mimeType: 'image/heic', fileSize: 1 }) ?? '', /JPEG/);
  assert.match(photoProblem({ mimeType: 'image/jpeg', fileSize: 9 * 1024 * 1024 }) ?? '', /8MB/);
});

test('picking again adds new photos, skips repeats, and stops at the limit', () => {
  const photo = (uri: string) => ({ uri, mimeType: 'image/jpeg', fileSize: 1 });
  assert.deepEqual(
    withPicked([photo('a')], [photo('a'), photo('b')]).map((p) => p.uri),
    ['a', 'b'],
  );
  const many = Array.from({ length: 25 }, (_, i) => photo(String(i)));
  assert.equal(withPicked([], many).length, MAX_PHOTOS);
});
