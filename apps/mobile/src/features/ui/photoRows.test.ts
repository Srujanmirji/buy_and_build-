import assert from 'node:assert/strict';
import { test } from 'node:test';
import { galleryLayout } from './photoRows.ts';

const indexes = (count: number) => {
  const { wide, columns } = galleryLayout(count);
  return [...wide, ...columns.flat()].map((tile) => tile.index).sort((a, b) => a - b);
};

test('every photo is placed once, whatever the count', () => {
  for (let count = 0; count <= 12; count += 1) {
    assert.deepEqual(indexes(count), Array.from({ length: count }, (_, index) => index));
  }
});

test('one large photo, then two staggered columns filled in turn (BrandGallery)', () => {
  const { wide, columns } = galleryLayout(5);
  assert.deepEqual(wide, [{ index: 0, height: 340 }]);
  assert.deepEqual(columns[0], [{ index: 1, height: 176 }, { index: 3, height: 264 }]);
  assert.deepEqual(columns[1], [{ index: 2, height: 236 }, { index: 4, height: 204 }]);
});

test('a photo left alone under the first has the full width', () => {
  const { wide, columns } = galleryLayout(2);
  assert.deepEqual(wide.map((tile) => tile.index), [0, 1]);
  assert.deepEqual(columns.flat(), []);
});
