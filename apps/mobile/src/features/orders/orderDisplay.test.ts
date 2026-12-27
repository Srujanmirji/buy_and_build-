import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Order } from '@buybuild/contracts/types';
import {
  asOrderFilter,
  matchingOrders,
  orderSections,
  orderSteps,
  canCancel,
  deliveryCodeToShow,
  newestFirst,
  orderItemsLine,
  orderStatusLine,
  paymentLine,
  spokenDigits,
} from './orderDisplay.ts';

const item = (name: string) => ({ name }) as never;

test('a paid order shows only where it is', () => {
  assert.equal(orderStatusLine({ status: 'dispatched', paymentStatus: 'paid' }), 'On the way');
});

test('money that needs attention is said', () => {
  // Every order in the app is unpaid until payment exists — this is the line
  // people will actually see.
  assert.equal(
    orderStatusLine({ status: 'placed', paymentStatus: 'unpaid' }),
    'Placed, not paid yet',
  );
  assert.equal(
    orderStatusLine({ status: 'confirmed', paymentStatus: 'failed' }),
    'Confirmed, payment failed',
  );
});

test('a partial refund is said on a paid order, with the amount', () => {
  assert.equal(
    orderStatusLine({ status: 'confirmed', paymentStatus: 'paid', refundedPaise: 120_000 }),
    'Confirmed, ₹1,200 refunded',
  );
  assert.equal(
    orderStatusLine({ status: 'delivered', paymentStatus: 'paid', refundedPaise: 50_050 }),
    'Delivered, ₹500.50 refunded',
  );
});

test('a full refund still reads Refunded, and a missing amount is no refund', () => {
  assert.equal(
    orderStatusLine({ status: 'cancelled', paymentStatus: 'refunded', refundedPaise: 268_200 }),
    'Cancelled, refunded',
  );
  assert.equal(orderStatusLine({ status: 'confirmed', paymentStatus: 'paid' }), 'Confirmed');
});

test('the order screen says paid and what went back', () => {
  assert.equal(
    paymentLine({ paymentStatus: 'paid', refundedPaise: 120_000 }),
    'Paid, ₹1,200 refunded',
  );
  assert.equal(paymentLine({ paymentStatus: 'paid', refundedPaise: 0 }), 'Paid');
  assert.equal(paymentLine({ paymentStatus: 'paid' }), 'Paid');
  assert.equal(paymentLine({ paymentStatus: 'refunded', refundedPaise: 268_200 }), 'Refunded');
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

  assert.deepEqual(
    sorted.map((o) => o.id),
    ['new', 'old'],
  );
  assert.equal(given[0]?.id, 'old', 'the cached list is untouched');
});

test('the delivery code is shown only while the order is on its way', () => {
  // No order can be delivered without it; before dispatch there is nothing to
  // read out, and after delivery the code is spent.
  assert.equal(deliveryCodeToShow({ status: 'dispatched', deliveryCode: '482193' }), '482193');
  for (const status of ['placed', 'confirmed', 'delivered', 'cancelled'] as const) {
    assert.equal(deliveryCodeToShow({ status, deliveryCode: '482193' }), null, status);
  }
  assert.equal(deliveryCodeToShow({ status: 'dispatched', deliveryCode: null }), null);
  assert.equal(deliveryCodeToShow({ status: 'dispatched' }), null);
});

test('a screen reader reads the code digit by digit', () => {
  // Read as one number, "482193" becomes "four hundred eighty-two thousand…".
  assert.equal(spokenDigits('482193'), '4 8 2 1 9 3');
});

test('only a placed order nobody has paid for can be cancelled', () => {
  const statuses = ['placed', 'confirmed', 'dispatched', 'delivered', 'cancelled'] as const;
  const payments = ['unpaid', 'pending', 'paid', 'failed', 'refunded'] as const;
  const cancellable = statuses.flatMap((status) =>
    payments
      .filter((paymentStatus) => canCancel({ status, paymentStatus }))
      .map((paymentStatus) => `${status}/${paymentStatus}`),
  );
  assert.deepEqual(cancellable, ['placed/unpaid', 'placed/pending']);
});

test('orders split into now and earlier, newest first, with empty parts left out', () => {
  const order = (
    placedAt: string,
    status: Order['status'],
    paymentStatus: Order['paymentStatus'] = 'paid',
  ) => ({ placedAt, status, paymentStatus });
  const orders = [
    order('2026-12-01', 'delivered'),
    order('2026-12-02', 'placed', 'unpaid'),
    order('2026-12-03', 'dispatched'),
    order('2026-12-04', 'cancelled', 'unpaid'),
  ];
  const read = (filter: string) =>
    orderSections(orders, asOrderFilter(filter)).map(({ title, data }) => [
      title,
      ...data.map((each) => each.placedAt),
    ]);
  assert.deepEqual(read('anything'), [
    ['Now', '2026-12-03', '2026-12-02'],
    ['Earlier', '2026-12-04', '2026-12-01'],
  ]);
  // A cancelled order is never one to pay.
  assert.deepEqual(read('pay'), [['Now', '2026-12-02']]);
  assert.deepEqual(read('way'), [['Now', '2026-12-03']]);
});

test('the steps are ticked as far as the order has come, and a cancelled one has none', () => {
  const steps = (status: Order['status']) =>
    orderSteps({ status, placedAt: '2026-12-01', deliveredAt: null }).map((each) => each.isDone);
  assert.deepEqual(steps('dispatched'), [true, true, true, false]);
  assert.deepEqual(steps('cancelled'), []);
});

test('the words over the list find an order by its number, its shop or a material in it', () => {
  const orders = [
    { orderCode: 'BNB-1', sellerName: 'Hubli Mart', items: [{ name: 'OPC 53 cement' }] },
    { orderCode: 'BNB-2', sellerName: null, items: [{ name: 'Steel bar' }] },
  ] as unknown as Order[];
  const found = (words: string) => matchingOrders(orders, words).map((order) => order.orderCode);
  assert.deepEqual(found(' CEMENT '), ['BNB-1']);
  assert.deepEqual(found('bnb-2'), ['BNB-2']);
  assert.deepEqual(found('hubli'), ['BNB-1']);
  assert.deepEqual(found(''), ['BNB-1', 'BNB-2']);
});
