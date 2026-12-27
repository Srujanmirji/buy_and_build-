import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadTime } from './leadTime.ts';

const now = new Date(2026, 11, 27, 18, 0);
const at = (day: number, hour: number, minute = 0) =>
  leadTime(new Date(2026, 11, day, hour, minute).toISOString(), now);

test('a lead says how long ago, then the time, then the day', () => {
  assert.equal(at(27, 17, 30), 'Just now');
  assert.equal(at(27, 17), '1 hour ago');
  assert.equal(at(27, 16), '2 hours ago');
  assert.equal(at(27, 9, 5), 'Today, 9:05 am');
  assert.equal(at(27, 0, 15), 'Today, 12:15 am');
  assert.equal(at(26, 23), 'Yesterday');
  assert.equal(at(22, 9), '5 days ago');
});
