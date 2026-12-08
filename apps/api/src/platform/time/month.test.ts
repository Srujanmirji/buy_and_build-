import assert from 'node:assert/strict';
import test from 'node:test';

import { startOfMonth } from './month.js';

// Midnight on the 1st in India is 18:30 UTC on the last day of the month before.

test('a month starts on the first, not thirty days ago', () => {
  // A rolling window would let someone who spent their five reveals on the
  // 31st spend five more on the 1st and still be inside "the last 30 days".
  assert.equal(
    startOfMonth(new Date('2026-08-22T13:45:00Z')).toISOString(),
    '2026-07-31T18:30:00.000Z',
  );
});

test('00:30 on the 1st in India already counts toward the new month', () => {
  // 2026-09-01T00:30+05:30 is still August in UTC.
  assert.equal(
    startOfMonth(new Date('2026-08-31T19:00:00Z')).toISOString(),
    '2026-08-31T18:30:00.000Z',
  );
});

test('23:59 on the 31st in India is still the old month', () => {
  assert.equal(
    startOfMonth(new Date('2026-08-31T18:29:00Z')).toISOString(),
    '2026-07-31T18:30:00.000Z',
  );
});

test('January does not roll back into the previous year', () => {
  assert.equal(
    startOfMonth(new Date('2026-01-01T00:15:00+05:30')).toISOString(),
    '2025-12-31T18:30:00.000Z',
  );
});
