import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sheet = readFileSync(new URL('./FilterSheet.tsx', import.meta.url), 'utf8');

test('the Filters page and its button stand clear of an iPhone’s keyboard', () => {
  // Android lifts the button itself (StickyAction); nothing does it for an iPhone.
  assert.match(sheet, /process\.env\.EXPO_OS === 'ios' \? cover : 0/);
  assert.match(sheet, /paddingBottom: lifted/);
  assert.match(sheet, /<StickyAction\s+isLifted=\{lifted > 0\}/);
  // The page is mounted while closed: an animation scheduled here would reach other sheets.
  assert.match(sheet, /useKeyboardCover\(false\)/);
});

test('Buy and Rent offer the same kinds the website does, land included', () => {
  for (const deal of ['buy', 'rent']) {
    assert.match(
      sheet,
      new RegExp(
        `${deal}: \\[\\.\\.\\.HOME_TYPES, \\.\\.\\.PLOT_TYPES, 'farmhouse', 'serviced_apartment'\\]`,
      ),
    );
  }
});
