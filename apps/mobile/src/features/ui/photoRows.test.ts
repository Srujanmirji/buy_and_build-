import assert from 'node:assert/strict';
import { test } from 'node:test';
import { galleryRows } from './photoRows.ts';

test('every photo is placed once, in order, whatever the count', () => {
  for (let count = 0; count <= 12; count += 1) {
    const placed = galleryRows(count).flatMap((row) => row.tiles.map((tile) => tile.index));
    assert.deepEqual(placed, Array.from({ length: count }, (_, index) => index));
  }
});

test('one large photo, then two pairs, then the pattern again', () => {
  assert.deepEqual(galleryRows(6).map((row) => row.tiles.length), [1, 2, 2, 1]);
});

test('a photo left alone on the last row has it to itself', () => {
  assert.equal(galleryRows(2)[1]?.tiles.length, 1);
});
