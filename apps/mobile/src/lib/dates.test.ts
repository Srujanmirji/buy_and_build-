import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatShortDate } from './dates.ts';

test('a date reads the way a person writes it', () => {
  // Midday UTC, so the calendar day is the same in any time zone the test runs in.
  assert.equal(formatShortDate('2026-09-01T12:00:00.000Z'), '1 Sep 2026');
});

test('no date, or a broken one, is no date — not 1 Jan 1970', () => {
  assert.equal(formatShortDate(null), null);
  assert.equal(formatShortDate(undefined), null);
  assert.equal(formatShortDate('not a date'), null);
});
