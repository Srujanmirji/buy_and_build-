import assert from 'node:assert/strict';
import test from 'node:test';

import { startOfMonth } from './month.js';

test('a month starts on the first, not thirty days ago', () => {
  // A rolling window would let someone who spent their five reveals on the
  // 31st spend five more on the 1st and still be inside "the last 30 days".
  assert.equal(
    startOfMonth(new Date('2026-08-22T13:45:00Z')).toISOString(),
    '2026-08-01T00:00:00.000Z',
  );
});

test('the first of the month is already inside its own month', () => {
  assert.equal(
    startOfMonth(new Date('2026-08-01T00:00:00Z')).toISOString(),
    '2026-08-01T00:00:00.000Z',
  );
});

test('January does not roll back into the previous year', () => {
  assert.equal(
    startOfMonth(new Date('2026-01-04T09:00:00Z')).toISOString(),
    '2026-01-01T00:00:00.000Z',
  );
});
