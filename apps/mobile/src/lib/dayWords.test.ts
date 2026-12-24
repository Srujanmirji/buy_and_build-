import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayMonth, dayWords, isThisWeek } from './dayWords.ts';

const now = new Date(2026, 11, 24, 9, 0);
const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour).toISOString();

test('a recent day is counted by the calendar, not in 24 hour blocks', () => {
  assert.equal(dayWords(at(2026, 12, 24, 0), now), 'Today');
  // 10 hours ago, but on the day before.
  assert.equal(dayWords(at(2026, 12, 23, 23), now), 'Yesterday');
  assert.equal(dayWords(at(2026, 12, 22), now), '2 days ago');
});

test('after a week it is a date, with the year once that is another one', () => {
  assert.equal(dayWords(at(2026, 12, 18), now), '6 days ago');
  assert.equal(dayWords(at(2026, 12, 17), now), '17 December');
  assert.equal(dayMonth(at(2025, 12, 1), now), '1 December 2025');
});

test('this week ends where the days stop being counted', () => {
  assert.equal(isThisWeek(at(2026, 12, 18), now), true);
  assert.equal(isThisWeek(at(2026, 12, 17), now), false);
});

test('a broken date says nothing', () => {
  assert.equal(dayWords('nonsense', now), '');
  assert.equal(dayMonth('nonsense', now), '');
  assert.equal(isThisWeek('nonsense', now), false);
});
