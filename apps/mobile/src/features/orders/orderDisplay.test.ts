import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newestFirst, orderItemsLine, orderStatusLine } from './orderDisplay.ts';

const item = (name: string) => ({ name }) as never;

test('a paid order shows only where it is', () => {
  assert.equal(orderStatusLine({ status: 'dispatched', paymentStatus: 'paid' }), 'On the way');
});

test('money that needs attention is said', () => {
  // Every order in the app is unpaid until payment exists — this is the line
  // people will actually see.
  assert.equal(orderStatusLine({ status: 'placed', paymentStatus: 'unpaid' }), 'Placed · Not paid yet');
  assert.equal(
    orderStatusLine({ status: 'confirmed', paymentStatus: 'failed' }),
    'Confirmed · Payment failed',
  );
});

test('an order is recognisable by its first item', () => {
  assert.equal(orderItemsLine({ items: [item('UltraTech Cement 50kg')] }), 'UltraTech Cement 50kg');
  assert.equal(
    orderItemsLine({ items: [item('UltraTech Cement 50kg'), item('TMT bar'), item('Sand')] }),
    'UltraTech Cement 50kg + 2 more',
  );
  assert.equal(orderItemsLine({ items: [] }), 'No items');
});

test('newest first, without reordering the list it was given', () => {
  const given = [
    { placedAt: '2026-09-01T10:00:00.000Z', id: 'old' },
    { placedAt: '2026-10-03T10:00:00.000Z', id: 'new' },
  ];
  const sorted = newestFirst(given);

  assert.deepEqual(sorted.map((o) => o.id), ['new', 'old']);
  assert.equal(given[0]?.id, 'old', 'the cached list is untouched');
});
