import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMemberSince, formatShortDate, postedAgo } from './dates.ts';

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

test('a card says how long ago, then falls back to the date', () => {
  const now = new Date(2026, 10, 20, 12);
  const daysBefore = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(postedAgo(daysBefore(0), now), 'today');
  assert.equal(postedAgo(daysBefore(1), now), 'yesterday');
  assert.equal(postedAgo(daysBefore(6), now), '6 days ago');
  assert.equal(postedAgo(daysBefore(7), now), '1 week ago');
  assert.equal(postedAgo(daysBefore(13), now), '1 week ago');
  assert.equal(postedAgo(daysBefore(14), now), '2 weeks ago');
  assert.equal(postedAgo(daysBefore(21), now), '3 weeks ago');
  assert.equal(postedAgo(daysBefore(90), now), formatShortDate(daysBefore(90)));
  assert.equal(postedAgo(null, now), null);
});

test('days are calendar days, not blocks of 24 hours', () => {
  const morning = new Date(2026, 10, 20, 10);
  assert.equal(postedAgo(new Date(2026, 10, 20, 0, 5).toISOString(), morning), 'today');
  assert.equal(postedAgo(new Date(2026, 10, 19, 23).toISOString(), morning), 'yesterday');
  assert.equal(postedAgo(new Date(2026, 10, 18, 23).toISOString(), morning), '2 days ago');
});
