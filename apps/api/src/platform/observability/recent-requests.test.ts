import assert from 'node:assert/strict';
import test from 'node:test';

import { RecentRequests } from './recent-requests.js';

const NOW = 1_700_000_000_000;
const MINUTE = 60_000;

function record(
  recent: RecentRequests,
  times: number,
  { method = 'GET', statusCode = 200, durationMs = 20 } = {},
  now = NOW,
) {
  for (let i = 0; i < times; i += 1) recent.record({ method, statusCode, durationMs }, now);
}

test('stays quiet below the minimum counts', () => {
  const recent = new RecentRequests();
  assert.equal(recent.problem(NOW), null);
  record(recent, 2, { statusCode: 500 });
  record(recent, 17, { durationMs: 5_000 });
  assert.equal(recent.problem(NOW), null);
});

test('raises on three failures out of few requests', () => {
  const recent = new RecentRequests();
  record(recent, 3, { statusCode: 503 });
  assert.equal(recent.problem(NOW), 'ERRORS_HIGH');
});

test('raises at 5% failures and not below', () => {
  const at = new RecentRequests();
  record(at, 95);
  record(at, 5, { statusCode: 500 });
  assert.equal(at.problem(NOW), 'ERRORS_HIGH');

  const below = new RecentRequests();
  record(below, 192);
  record(below, 8, { statusCode: 500 });
  assert.equal(below.problem(NOW), null);
});

test('does not count client errors as failures', () => {
  const recent = new RecentRequests();
  record(recent, 50, { statusCode: 404 });
  assert.equal(recent.problem(NOW), null);
});

test('raises when more than 5% of reads are slow', () => {
  const recent = new RecentRequests();
  record(recent, 19);
  record(recent, 1, { durationMs: 2_001 });
  assert.equal(recent.problem(NOW), null);
  record(recent, 1, { durationMs: 2_001 });
  assert.equal(recent.problem(NOW), 'SLOW');
});

test('does not count slow writes, or reads of exactly two seconds', () => {
  const recent = new RecentRequests();
  record(recent, 30, { durationMs: 2_000 });
  record(recent, 30, { method: 'POST', durationMs: 9_000 });
  assert.equal(recent.problem(NOW), null);
});

test('a check every five minutes sees every bad minute, and it clears after that', () => {
  const recent = new RecentRequests();
  record(recent, 5, { statusCode: 500 });
  assert.equal(recent.problem(NOW + 5 * MINUTE), 'ERRORS_HIGH');
  assert.equal(recent.problem(NOW + 6 * MINUTE), null);
});

test('forgets old minutes as it records', () => {
  const recent = new RecentRequests();
  record(recent, 5, { statusCode: 500 });
  record(recent, 1, {}, NOW + 10 * MINUTE);
  assert.equal(recent.problem(NOW), null);
});
