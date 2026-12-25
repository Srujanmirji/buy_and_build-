import assert from 'node:assert/strict';
import test from 'node:test';
import { mosaicRows } from './mosaic.ts';

const shape = (slots: number) => mosaicRows(slots).map((row) => `${row.kind}:${row.slots.join(',')}`);

test('the board: a cover, a tall one beside two, then a small one beside Add', () => {
  assert.deepEqual(shape(6), ['cover:0', 'trio:1,2,3', 'pair:4,5']);
});

test('with no photos the Add tile stands where the cover will', () => {
  assert.deepEqual(shape(1), ['cover:0']);
});

test('a slot left over alone takes the whole width, and two share a row', () => {
  assert.deepEqual(shape(2), ['cover:0', 'wide:1']);
  assert.deepEqual(shape(3), ['cover:0', 'pair:1,2']);
  assert.deepEqual(shape(5), ['cover:0', 'trio:1,2,3', 'wide:4']);
});

test('threes and twos take turns, and every slot is drawn once', () => {
  assert.deepEqual(shape(11), ['cover:0', 'trio:1,2,3', 'pair:4,5', 'trio:6,7,8', 'pair:9,10']);
  for (let slots = 0; slots <= 21; slots += 1) {
    assert.deepEqual(
      mosaicRows(slots).flatMap((row) => row.slots),
      Array.from({ length: slots }, (_, index) => index),
    );
  }
});
