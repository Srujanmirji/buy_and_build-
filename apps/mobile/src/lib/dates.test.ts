import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMemberSince, formatShortDate } from './dates.ts';

test('a date reads the way a person writes it', () => {
  // Local noon: the same calendar day in any time zone the tests run in. Midday
  // UTC is already the next day in UTC+12.
  assert.equal(formatShortDate(new Date(2026, 8, 1, 12).toISOString()), '1 Sep 2026');
});

test('no date, or a broken one, is no date — not 1 Jan 1970', () => {
  assert.equal(formatShortDate(null), null);
  assert.equal(formatShortDate(undefined), null);
  assert.equal(formatShortDate('not a date'), null);
});

test('member since is a month and year, or nothing', () => {
  assert.equal(formatMemberSince('2026-10-15T10:00:00.000Z'), 'Member since Oct 2026');
  assert.equal(formatMemberSince(null), null);
  assert.equal(formatMemberSince('nope'), null);
});
