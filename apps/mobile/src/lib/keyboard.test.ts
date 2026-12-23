import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyboardOverlap } from './keyboard.ts';

test('the reported height leaves out the navigation bar, which the keyboard covers too', () => {
  assert.equal(keyboardOverlap(300, 48), 348);
  assert.equal(keyboardOverlap(300, 0), 300);
});

test('a closed or floating keyboard covers nothing', () => {
  assert.equal(keyboardOverlap(0, 48), 0);
  // Floating: Android calls it visible with no inset, less the navigation bar.
  assert.equal(keyboardOverlap(-48, 48), 0);
});
