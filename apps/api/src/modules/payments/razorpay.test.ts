import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import {
  isTestKey,
  isValidPaymentSignature,
  isValidWebhookSignature,
  readRazorpayConfig,
} from './razorpay.js';

const CONFIG = { keyId: 'rzp_test_abc123', keySecret: 'a-secret-nobody-else-has' };

function sign(orderId: string, paymentId: string, secret: string): string {
  return createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

test('accepts a signature Razorpay could have produced', () => {
  const signature = sign('order_x', 'pay_y', CONFIG.keySecret);

  assert.equal(
    isValidPaymentSignature(CONFIG, {
      orderId: 'order_x',
      paymentId: 'pay_y',
      signature,
    }),
    true,
  );
});

test('refuses a signature made with the wrong secret', () => {
  // The failure this guards: anyone able to POST "I paid" and be believed.
  const forged = sign('order_x', 'pay_y', 'a-secret-an-attacker-guessed');

  assert.equal(
    isValidPaymentSignature(CONFIG, { orderId: 'order_x', paymentId: 'pay_y', signature: forged }),
    false,
  );
});

test('refuses a real signature replayed against a different order', () => {
  // Signatures cover order|payment together, so one cannot be lifted from a
  // ₹100 order and reused to settle a ₹100,000 one.
  const signature = sign('order_cheap', 'pay_y', CONFIG.keySecret);

  assert.equal(
    isValidPaymentSignature(CONFIG, {
      orderId: 'order_expensive',
      paymentId: 'pay_y',
      signature,
    }),
    false,
  );
});

test('refuses junk without throwing', () => {
  // A malformed signature is an attacker probing, not a crash to hand them.
  for (const signature of ['', 'not-hex', 'zz', 'aa']) {
    assert.equal(
      isValidPaymentSignature(CONFIG, { orderId: 'o', paymentId: 'p', signature }),
      false,
      signature,
    );
  }
});

test('reads no config when the keys are unset, rather than throwing', () => {
  // Merchant KYC is still pending; the rest of the app has to keep working.
  const savedId = process.env.RAZORPAY_KEY_ID;
  const savedSecret = process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;

  assert.equal(readRazorpayConfig(), null);

  if (savedId) process.env.RAZORPAY_KEY_ID = savedId;
  if (savedSecret) process.env.RAZORPAY_KEY_SECRET = savedSecret;
});

test('knows a test key from a live one', () => {
  assert.equal(isTestKey(CONFIG), true);
  assert.equal(isTestKey({ ...CONFIG, keyId: 'rzp_live_abc123' }), false);
});

test('a webhook is believed only when signed over the exact bytes sent', () => {
  const secret = 'webhook-secret';
  const body = Buffer.from('{"event":"payment.captured"}');
  const signature = createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(isValidWebhookSignature(secret, body, signature), true);
  // Re-serialised JSON is different bytes: it must not pass.
  assert.equal(
    isValidWebhookSignature(secret, Buffer.from('{"event": "payment.captured"}'), signature),
    false,
  );
  assert.equal(isValidWebhookSignature('other-secret', body, signature), false);
  assert.equal(isValidWebhookSignature(secret, body, 'not-hex'), false);
});
