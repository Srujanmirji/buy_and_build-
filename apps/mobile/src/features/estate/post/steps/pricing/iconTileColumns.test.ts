import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iconTileColumns } from './iconTileColumns.ts';

test('three tiles stay three to a row at normal text', () => {
  for (const width of [320, 360, 412]) assert.equal(iconTileColumns(3, width, 1), 3);
  assert.equal(iconTileColumns(3, 360, 1.15), 3);
});

test('larger text drops three to two, so no word breaks in the middle', () => {
  assert.equal(iconTileColumns(3, 412, 1.3), 2);
  assert.equal(iconTileColumns(3, 360, 1.2), 2);
  // A narrow phone has no room to spare for any growth.
  assert.equal(iconTileColumns(3, 320, 1.06), 2);
});

test('two columns are never changed', () => {
  assert.equal(iconTileColumns(2, 320, 2), 2);
});
