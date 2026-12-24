import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iosKeyboardOverlap, keyboardOverlap } from './keyboard.ts';

test('the reported height leaves out the navigation bar, which the keyboard covers too', () => {
  assert.equal(keyboardOverlap(300, 48), 348);
  assert.equal(keyboardOverlap(300, 0), 300);
});

test('a closed or floating keyboard covers nothing', () => {
  assert.equal(keyboardOverlap(0, 48), 0);
  // Floating: Android calls it visible with no inset, less the navigation bar.
  assert.equal(keyboardOverlap(-48, 48), 0);
});

test('a view above the tab bar gives up only what the keyboard covers of it', () => {
  // The tab bar and the navigation bar under it, 104 in all, are already below the view.
  assert.equal(keyboardOverlap(300, 24, 104), 220);
  // A strip of suggestions no taller than the tab bar covers none of the view.
  assert.equal(keyboardOverlap(60, 24, 104), 0);
  assert.equal(keyboardOverlap(0, 24, 104), 0);
});

test('on iPhone the keyboard covers from its top edge to the bottom of the window', () => {
  assert.equal(iosKeyboardOverlap(844, 508), 336);
  // Gone: its top is at, or past, the bottom of the window.
  assert.equal(iosKeyboardOverlap(844, 844), 0);
  assert.equal(iosKeyboardOverlap(844, 900), 0);
  // With cross-fade transitions iOS reports 0 for a closing keyboard, which would cover everything.
  assert.equal(iosKeyboardOverlap(844, 0), 0);
});
