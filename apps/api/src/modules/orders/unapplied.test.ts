import assert from 'node:assert/strict';
import test from 'node:test';

import { orderCodeOf, refundIdFor, unappliedReason } from './unapplied.js';

const payment = { amountPaise: 256_000, paymentId: '5114910' };
const placed = {
  gatewayOrderId: 'BNB-2026-000123-a1b2c3',
  gatewayPaymentId: null,
  paymentStatus: 'pending',
  status: 'placed',
  totalPaise: 256_000,
};

test('a payment after the order was cancelled is held as order_cancelled', () => {
  assert.equal(
    unappliedReason(
      { ...placed, paymentStatus: 'unpaid', status: 'cancelled' },
      payment,
      placed.gatewayOrderId,
    ),
    'order_cancelled',
  );
});

test('a cancelled order wins over every other reason, whatever attempt it was paid on', () => {
  assert.equal(
    unappliedReason(
      { ...placed, status: 'cancelled' },
      { ...payment, amountPaise: 1 },
      'BNB-2026-000123-000000',
    ),
    'order_cancelled',
  );
});

test('a payment on an earlier attempt is held as earlier_attempt', () => {
  assert.equal(unappliedReason(placed, payment, 'BNB-2026-000123-000000'), 'earlier_attempt');
});

test('a second payment on a paid order is held as second_payment', () => {
  const paid = { ...placed, gatewayPaymentId: '999', paymentStatus: 'paid', status: 'confirmed' };
  assert.equal(unappliedReason(paid, payment, placed.gatewayOrderId), 'second_payment');
  assert.equal(
    unappliedReason({ ...paid, paymentStatus: 'refunded' }, payment, placed.gatewayOrderId),
    'second_payment',
  );
});

test('a payment for a different amount is held as amount_mismatch', () => {
  assert.equal(
    unappliedReason(placed, { ...payment, amountPaise: 255_900 }, placed.gatewayOrderId),
    'amount_mismatch',
  );
});

test('the order’s own payment reported again is not unapplied', () => {
  const paid = {
    ...placed,
    gatewayPaymentId: payment.paymentId,
    paymentStatus: 'paid',
    status: 'confirmed',
  };
  assert.equal(unappliedReason(paid, payment, placed.gatewayOrderId), null);
});

test('a payment the order can still take is left to be applied, not held', () => {
  assert.equal(unappliedReason(placed, payment, placed.gatewayOrderId), null);
});

test('the order code is read back from a gateway order id', () => {
  assert.equal(orderCodeOf('BNB-2026-000123-a1b2c3'), 'BNB-2026-000123');
  assert.equal(orderCodeOf('BB-0001-0f0f0f'), 'BB-0001');
  assert.equal(orderCodeOf('cf_order_without_attempt'), null, 'no attempt suffix');
  assert.equal(orderCodeOf('BNB-2026-000123-XYZ123'), null, 'not lowercase hex');
  assert.equal(orderCodeOf('-a1b2c3'), null);
});

test('each refund attempt gets its own id, within Cashfree’s 3–40 letters and digits', () => {
  const first = refundIdFor('5114910', 1);
  const second = refundIdFor('5114910', 2);
  assert.notEqual(first, second);
  for (const id of [
    first,
    second,
    refundIdFor('x'.repeat(80), 999),
    refundIdFor('cf_pay-12/34', 1),
  ]) {
    assert.match(id, /^[A-Za-z0-9]{3,40}$/, id);
  }
  assert.equal(
    refundIdFor('5114910', 1),
    refundIdFor('5114910', 1),
    'the same attempt names the same refund',
  );
});
