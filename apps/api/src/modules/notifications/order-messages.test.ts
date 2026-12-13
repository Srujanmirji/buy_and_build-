import assert from 'node:assert/strict';
import test from 'node:test';

import {
  orderCancelled,
  orderConfirmed,
  orderDelivered,
  orderDeliveredToSeller,
  orderDispatched,
  orderReceived,
  orderRefunded,
  orderRefundedToSeller,
  paymentUnapplied,
  type OrderAudience,
  type SettledRefund,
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

const partial: SettledRefund = { refundId: 'rf000001', amountPaise: 1_000_000, cancelsOrder: false, wasDispatched: false };
const cancelling: SettledRefund = { refundId: 'rf000002', amountPaise: 4_820_000, cancelsOrder: true, wasDispatched: false };
/** All of it back on a delivered order: a return, so nothing is cancelled. */
const returned: SettledRefund = { refundId: 'rf000003', amountPaise: 4_820_000, cancelsOrder: false, wasDispatched: false };

test('an unpaid order that expired tells the buyer why, and that nothing was charged', () => {
  const n = orderCancelled(order, 3);
  assert.equal(n.userId, 'buyer-1');
  assert.equal(n.kind, 'order_cancelled');
  assert.equal(n.title, 'Order cancelled');
  assert.equal(n.body, "#BNB-2026-000123 wasn't paid within 3 days, so we cancelled it. You weren't charged.");
  assert.equal(n.link, '/order/BNB-2026-000123');
  assert.equal(n.dedupeKey, 'order:BNB-2026-000123:cancelled');
});

test('a partial refund tells the buyer the amount of that refund', () => {
  const n = orderRefunded(order, partial);
  assert.equal(n.userId, 'buyer-1');
  assert.equal(n.kind, 'order_refunded');
  assert.equal(n.title, 'Refund issued');
  assert.equal(n.body, '#BNB-2026-000123 · ₹10,000 refunded. It can take a few working days to reach your account.');
  assert.equal(n.link, '/order/BNB-2026-000123');
  assert.equal(n.dedupeKey, 'refund:rf000001:succeeded');
});

test('the refund that cancels the order says so, in one notification', () => {
  const n = orderRefunded(order, cancelling);
  assert.equal(n.title, 'Order cancelled and refunded');
  assert.match(n.body, /^#BNB-2026-000123 · ₹48,200 refunded\./);
});

test('a full refund of a delivered order is a refund, not a cancellation', () => {
  assert.equal(orderRefunded(order, returned).title, 'Refund issued');
});

test('the seller is told a cancelled order must not be sent', () => {
  const n = orderRefundedToSeller(order, cancelling);
  assert.equal(n?.userId, 'seller-user-1');
  assert.equal(n?.kind, 'order_refunded_seller');
  assert.equal(n?.title, 'Order cancelled');
  assert.equal(n?.body, "#BNB-2026-000123 was cancelled and the buyer refunded. Don't send it.");
  assert.equal(n?.link, '/seller/orders');
  assert.equal(n?.dedupeKey, 'refund:rf000002:seller');
});

test('the seller is told a partial refund or a return takes from their payout', () => {
  for (const refund of [partial, returned]) {
    const n = orderRefundedToSeller(order, refund);
    assert.equal(n?.title, 'Refund on #BNB-2026-000123');
    assert.match(n?.body ?? '', /refunded to the buyer\. Your payout goes down to match\.$/);
  }
  assert.match(orderRefundedToSeller(order, partial)?.body ?? '', /^₹10,000 of #BNB-2026-000123/);
});

test('platform stock has no seller to tell about a refund', () => {
  assert.equal(orderRefundedToSeller({ ...order, sellerUserId: null }, cancelling), null);
});

test('cancel and refund messages are lock-screen safe: no phone number or code', () => {
  for (const n of [
    orderCancelled(order, 3),
    orderRefunded(order, partial),
    orderRefunded(order, cancelling),
    orderRefundedToSeller(order, cancelling),
    orderRefundedToSeller(order, partial),
  ]) {
    assert.ok(n);
    assert.doesNotMatch(n.body.replace(order.orderCode, ''), /\d{6}/);
    assert.match(n.link ?? '', /^\/[A-Za-z0-9/_-]*$/);
  }
});

test('a refund that is not whole rupees is told to the paisa, never rounded', () => {
  const odd: SettledRefund = { ...partial, amountPaise: 100_050 };
  assert.match(orderRefunded(order, odd).body, /₹1,000\.50 refunded/);
  assert.match(orderRefundedToSeller(order, odd)?.body ?? '', /^₹1,000\.50 of/);
  assert.match(orderRefunded(order, { ...partial, amountPaise: 49 }).body, /₹0\.49 refunded/);
});

test('a seller whose cancelled order is already with the driver is not told to hold it back', () => {
  const n = orderRefundedToSeller(order, { ...cancelling, wasDispatched: true });
  assert.equal(n?.title, 'Order cancelled');
  assert.equal(n?.body, "#BNB-2026-000123 was cancelled and the buyer refunded. It's already with the driver; we'll be in touch about getting it back.");
});

test('a held payment tells the buyer it came too late, and that it will be refunded', () => {
  const held = { amountPaise: 4_820_000, gatewayPaymentId: '5114910' };
  const cancelled = paymentUnapplied(order, { ...held, reason: 'order_cancelled' });
  assert.equal(cancelled.userId, 'buyer-1');
  assert.equal(cancelled.kind, 'payment_unapplied');
  assert.equal(cancelled.title, 'Payment to be refunded');
  assert.equal(cancelled.body, "We received ₹48,200 for #BNB-2026-000123 after it was cancelled. We'll refund it to you.");
  assert.equal(cancelled.link, '/order/BNB-2026-000123');
  assert.equal(cancelled.dedupeKey, 'unapplied:5114910');

  assert.match(paymentUnapplied(order, { ...held, reason: 'earlier_attempt' }).body, /on an earlier payment attempt\. We'll refund it/);
  assert.match(paymentUnapplied(order, { ...held, reason: 'amount_mismatch' }).body, /didn't match the order total\. We'll refund it/);
  assert.match(paymentUnapplied(order, { ...held, reason: 'second_payment' }).body, /^We received a second payment of ₹48,200 for #BNB-2026-000123\. We'll refund it to you\.$/);
});
