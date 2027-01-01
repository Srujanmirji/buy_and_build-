import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bySend } from './enquiry-sends.ts';

const AT = '2027-01-01T05:00:00.000Z';
const EARLIER = '2026-12-31T05:00:00.000Z';

test('joins the products of one send and keeps the order', () => {
  const rows = [
    { id: 'a', createdAt: AT },
    { id: 'b', createdAt: AT },
    { id: 'c', createdAt: EARLIER },
  ];
  assert.deepEqual(
    bySend(rows).map((send) => send.map((row) => row.id)),
    [['a', 'b'], ['c']],
  );
});

test('keeps two buyers apart when they sent at the same instant', () => {
  const rows = [
    { id: 'a', createdAt: AT, buyerPhone: '1' },
    { id: 'b', createdAt: AT, buyerPhone: '2' },
    { id: 'c', createdAt: AT, buyerPhone: '1' },
  ];
  assert.deepEqual(
    bySend(rows).map((send) => send.map((row) => row.id)),
    [['a', 'c'], ['b']],
  );
});

test('has nothing for no rows', () => {
  assert.deepEqual(bySend([]), []);
});
