import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productPhotos } from './productPhotos.ts';

const SITE = 'https://example.test';
const tmt = {
  category: 'steel',
  imageUrl: '/tmt.jpg',
  images: ['https://cdn.example.test/yard.jpg', '/tmt.jpg', ''],
};

test("the main photo comes first, then the gallery's, each once and with an address", () => {
  assert.deepEqual(productPhotos(tmt, SITE), [
    'https://example.test/tmt.jpg',
    'https://cdn.example.test/yard.jpg',
  ]);
});

test("cement shows the plain bag, so no company's photos are opened", () => {
  assert.deepEqual(productPhotos({ ...tmt, category: 'cement' }, SITE), []);
});

test('a product with no photo, or no website to load it from, has none', () => {
  assert.deepEqual(productPhotos({ category: 'steel', imageUrl: null }, SITE), []);
  assert.deepEqual(productPhotos({ category: 'steel', imageUrl: '/tmt.jpg' }, ''), []);
});
