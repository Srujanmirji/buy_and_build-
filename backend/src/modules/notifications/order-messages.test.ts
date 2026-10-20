import assert from 'node:assert/strict';
import test from 'node:test';

import {
  orderConfirmed,
  orderDelivered,
  orderDeliveredToSeller,
  orderDispatched,
  orderReceived,
  type OrderAudience,
} from './order-messages.js';

const order: OrderAudience = {
  orderCode: 'BNB-2026-000123',
  buyerUserId: 'buyer-1',
  sellerUserId: 'seller-user-1',
  totalPaise: 4_820_000,
  itemCount: 3,
};

test('the buyer is told the order is confirmed, with the amount', () => {
  const n = orderConfirmed(order);
  assert.equal(n.userId, 'buyer-1');
  assert.equal(n.body, '#BNB-2026-000123 · ₹48,200. We will tell you when it is on the way.');
  assert.equal(n.dedupeKey, 'order:BNB-2026-000123:confirmed');
});

test('the seller is told about a new order — unless there is no seller', () => {
  assert.equal(orderReceived(order)?.userId, 'seller-user-1');
  assert.match(orderReceived(order)?.body ?? '', /3 items/);
  // The platform's own stock owes nobody a notification.
  assert.equal(orderReceived({ ...order, sellerUserId: null }), null);
});

test('dispatched never carries the delivery code — it says where to find it', () => {
  const n = orderDispatched(order);
  assert.equal(n.title, 'On the way');
  assert.match(n.body, /delivery code is in the app/);
  // The order code has six digits of its own; with it removed, none may remain.
  assert.doesNotMatch(n.body.replace(order.orderCode, ''), /\d{6}/, 'no six-digit code on a lock screen');
});

test('delivered tells the buyer how long they have to report a problem', () => {
  assert.match(orderDelivered(order, 3).body, /within 3 days/);
  assert.match(orderDelivered(order, 1).body, /within 1 day\./);
  assert.match(orderDelivered(order, 0).body, /Tell us today/);
});

test('the seller is told the date they are paid, in Indian time', () => {
  // 20:00 UTC on 7 Oct is already 8 Oct in India.
  const n = orderDeliveredToSeller(order, new Date('2026-10-07T20:00:00Z'));
  assert.match(n?.body ?? '', /released on 8 Oct 2026/);
  assert.equal(orderDeliveredToSeller({ ...order, sellerUserId: null }, new Date()), null);
});

test('every order message links into the app and dedupes per order', () => {
  for (const n of [
    orderConfirmed(order),
    orderReceived(order),
    orderDispatched(order),
    orderDelivered(order, 3),
    orderDeliveredToSeller(order, new Date()),
  ]) {
    assert.ok(n);
    assert.match(n.link ?? '', /^\/[A-Za-z0-9/_-]*$/);
    assert.match(n.dedupeKey ?? '', /^order:BNB-2026-000123:/);
  }
});
