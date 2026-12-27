import assert from 'node:assert/strict';
import { test } from 'node:test';
import { photoRooms, photosOf } from './photoRooms.ts';

const photos = [
  { uri: 'a', label: 'Kitchen' },
  { uri: 'b', label: null },
  { uri: 'c', label: 'Balcony' },
  { uri: 'd', label: 'Kitchen' },
];

test('each named room is a pill with its count, and one room alone is no choice', () => {
  assert.deepEqual(photoRooms(photos), [
    { label: null, count: 4 },
    { label: 'Kitchen', count: 2 },
    { label: 'Balcony', count: 1 },
  ]);
  assert.deepEqual(photoRooms(photos.slice(0, 2)), []);
});

test('a filtered photo still opens at its place among all of them', () => {
  assert.deepEqual(photosOf(photos, 'Kitchen').map((photo) => photo.index), [0, 3]);
  assert.equal(photosOf(photos, null).length, 4);
});
