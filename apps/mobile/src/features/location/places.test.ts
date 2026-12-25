import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceSuggestion } from '@buybuild/contracts/types';
import { placeRows } from './places.ts';

const suggestion = (label: string, more: Partial<PlaceSuggestion> = {}): PlaceSuggestion => ({
  label,
  pincode: '580021',
  district: 'Dharwad',
  state: 'Karnataka',
  isDeliverable: false,
  ...more,
});

test('an area row is named for the area, and its pincode is its own', () => {
  const [row] = placeRows([suggestion('Vidyanagar, Dharwad, Karnataka')]);
  assert.deepEqual(row, {
    key: '580021-Vidyanagar, Dharwad, Karnataka',
    pincode: '580021',
    name: 'Vidyanagar',
    detail: 'Dharwad, Karnataka',
    isWholeCity: false,
  });
});

test('a city or district row covers many pincodes, so its own is only a stand-in', () => {
  const rows = placeRows([
    suggestion('Hubballi (Dharwad), Karnataka'),
    suggestion('Dharwad, Karnataka'),
  ]);
  assert.deepEqual(
    rows.map((row) => [row.name, row.detail, row.isWholeCity]),
    [
      ['Hubballi (Dharwad)', 'Karnataka', true],
      ['Dharwad', 'Karnataka', true],
    ],
  );
});

test('a typed pincode is exact, and the dashed label is never shown', () => {
  const [row] = placeRows([suggestion('580021 — Hubballi, Karnataka', { city: 'Hubballi' })]);
  assert.deepEqual([row?.name, row?.detail, row?.isWholeCity], ['Hubballi', 'Karnataka', false]);
  const [bare] = placeRows([suggestion('580021 — Dharwad, Karnataka')]);
  assert.equal(bare?.name, 'Dharwad');
});
