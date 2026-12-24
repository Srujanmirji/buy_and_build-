import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasPieces, isCramped } from './layoutRules.ts';

test('side by side gives way where the measured words would break', () => {
  // Width and text size from which a word or a button no longer fits its half.
  for (const [width, fontScale] of [
    [320, 1.1],
    [360, 1.3],
    [412, 1.4],
    [412, 2],
  ] as const) {
    assert.equal(isCramped(width, fontScale), true, `${width} at ${fontScale}`);
  }
  for (const [width, fontScale] of [
    [320, 1],
    [360, 1],
    [412, 1],
    [412, 1.15],
  ] as const) {
    assert.equal(isCramped(width, fontScale), false, `${width} at ${fontScale}`);
  }
});

test('the month is drawn in pieces only while they can be told apart', () => {
  assert.equal(hasPieces(5), true);
  assert.equal(hasPieces(12), true);
  assert.equal(hasPieces(13), false);
  assert.equal(hasPieces(1000), false);
});
