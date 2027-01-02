import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asLeadSince, leadsSince } from './leadSince.ts';

const NOW = new Date('2026-12-31T12:00:00Z');
const LEADS = [
  { id: 'today', revealedAt: '2026-12-31T09:00:00Z' },
  { id: 'week', revealedAt: '2026-12-24T12:00:00Z' },
  { id: 'month', revealedAt: '2026-12-24T11:59:59Z' },
  { id: 'old', revealedAt: '2026-11-30T12:00:00Z' },
];
const ids = (since: string | undefined) =>
  leadsSince(LEADS, asLeadSince(since), NOW).map((lead) => lead.id);

test('leads are kept to the last 7 or 30 days, to the minute', () => {
  assert.deepEqual(ids('7'), ['today', 'week']);
  assert.deepEqual(ids('30'), ['today', 'week', 'month']);
});

test('no range, or one that is not offered, shows every lead', () => {
  for (const since of [undefined, '', '90', 'x']) assert.equal(ids(since).length, 4, since);
});
