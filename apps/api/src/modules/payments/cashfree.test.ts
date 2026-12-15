import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import {
  isValidWebhookSignature,
  cashfreeSetupProblem,
  readCashfreeConfig,
  refundUpdateIn,
  successfulPaymentIn,
  toPaise,
  toRupees,
} from './cashfree.js';

const SECRET = 'a-secret-nobody-else-has';
const TIMESTAMP = '1746427759733';
const BODY = Buffer.from('{"data":{"payment":{"payment_amount":170.00}},"type":"X"}');

/** Cashfree's documented algorithm: base64(HMAC-SHA256(timestamp + rawBody, clientSecret)). */
function sign(secret: string, timestamp: string, body: Buffer): string {
  return createHmac('sha256', secret)
    .update(timestamp + body.toString('utf8'))
    .digest('base64');
}

test('accepts a webhook signed the way Cashfree documents', () => {
  assert.equal(
    isValidWebhookSignature(SECRET, {
      rawBody: BODY,
      signature: sign(SECRET, TIMESTAMP, BODY),
      timestamp: TIMESTAMP,
    }),
    true,
  );
});

test('refuses a webhook signed with the wrong secret', () => {
  // The failure this guards: anyone able to POST "it was paid" and be believed.
  assert.equal(
    isValidWebhookSignature(SECRET, {
      rawBody: BODY,
      signature: sign('a-guess', TIMESTAMP, BODY),
      timestamp: TIMESTAMP,
    }),
    false,
  );
});

test('refuses a real signature moved to another timestamp or a re-serialised body', () => {
  const signature = sign(SECRET, TIMESTAMP, BODY);

  assert.equal(
    isValidWebhookSignature(SECRET, { rawBody: BODY, signature, timestamp: '1746427759734' }),
    false,
  );
  // 170.00 parsed and written back is 170: different bytes, so not the signed body.
  const reserialised = Buffer.from(JSON.stringify(JSON.parse(BODY.toString('utf8'))));
  assert.equal(
    isValidWebhookSignature(SECRET, { rawBody: reserialised, signature, timestamp: TIMESTAMP }),
    false,
  );
});

test('refuses junk and missing headers without throwing', () => {
  for (const [signature, timestamp] of [
    ['', TIMESTAMP],
    [sign(SECRET, TIMESTAMP, BODY), ''],
    ['not base64 at all!', TIMESTAMP],
    ['aa', TIMESTAMP],
  ] as const) {
    assert.equal(isValidWebhookSignature(SECRET, { rawBody: BODY, signature, timestamp }), false);
  }
});

test('reads a successful payment from either webhook version', () => {
  const event = (id: unknown) => ({
    data: {
      order: { order_id: 'BNB-2026-000001-a1b2c3' },
      payment: { cf_payment_id: id, payment_amount: 2560.5, payment_status: 'SUCCESS' },
    },
    type: 'PAYMENT_SUCCESS_WEBHOOK',
  });

  assert.deepEqual(successfulPaymentIn(event('1453002795')), {
    amountPaise: 256050,
    orderId: 'BNB-2026-000001-a1b2c3',
    paymentId: '1453002795',
  });
  // Version 2023-08-01 sends the id as a number.
  assert.equal(successfulPaymentIn(event(1453002795))?.paymentId, '1453002795');
});

test('ignores events that are not a successful payment', () => {
  const failed = {
    data: {
      order: { order_id: 'o' },
      payment: { cf_payment_id: '1', payment_amount: 1, payment_status: 'FAILED' },
    },
    type: 'PAYMENT_FAILED_WEBHOOK',
  };
  assert.equal(successfulPaymentIn(failed), null);
  assert.equal(successfulPaymentIn({ ...failed, type: 'PAYMENT_SUCCESS_WEBHOOK' }), null);
  assert.equal(successfulPaymentIn({ type: 'PAYMENT_SUCCESS_WEBHOOK' }), null);
  assert.equal(successfulPaymentIn(null), null);
});

test('converts between paise and rupees without floating-point drift', () => {
  assert.equal(toRupees(1015), 10.15);
  assert.equal(toPaise(10.15), 1015);
  assert.equal(toPaise(0.29), 29);
  assert.equal(toPaise(toRupees(268200)), 268200);
});

test('stays in sandbox unless production is asked for by name', (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  delete process.env.NODE_ENV;

  delete process.env.CASHFREE_CLIENT_ID;
  assert.equal(readCashfreeConfig(), null);
  assert.equal(cashfreeSetupProblem(), null, 'no keys is "not set up", not a mistake');

  process.env.CASHFREE_CLIENT_ID = 'id';
  process.env.CASHFREE_CLIENT_SECRET = 'secret';
  delete process.env.CASHFREE_ENV;
  assert.equal(readCashfreeConfig()?.mode, 'sandbox');
  process.env.CASHFREE_ENV = 'sandbox';
  assert.equal(readCashfreeConfig()?.mode, 'sandbox');
  process.env.CASHFREE_ENV = 'production';
  assert.equal(readCashfreeConfig()?.mode, 'production');
});

test('a misspelt mode switches Cashfree off rather than guessing', (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  delete process.env.NODE_ENV;
  process.env.CASHFREE_CLIENT_ID = 'id';
  process.env.CASHFREE_CLIENT_SECRET = 'secret';

  for (const typo of ['prod', 'live', 'Production ', 'PRODUCTION']) {
    process.env.CASHFREE_ENV = typo;
    const expected = typo.trim().toLowerCase() === 'production' ? 'production' : null;
    assert.equal(readCashfreeConfig()?.mode ?? null, expected, typo);
    assert.equal(cashfreeSetupProblem() === null, expected !== null, typo);
  }
});

test('the live server never takes test payments', (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.NODE_ENV = 'production';
  process.env.CASHFREE_CLIENT_ID = 'id';
  process.env.CASHFREE_CLIENT_SECRET = 'secret';

  delete process.env.CASHFREE_ENV;
  assert.equal(readCashfreeConfig(), null);
  assert.match(cashfreeSetupProblem() ?? '', /sandbox/);
  process.env.CASHFREE_ENV = 'sandbox';
  assert.equal(readCashfreeConfig(), null);

  process.env.CASHFREE_ENV = 'production';
  assert.equal(readCashfreeConfig()?.mode, 'production');
  assert.equal(cashfreeSetupProblem(), null);
});

test('the site address for the way back is taken only as an https origin', (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  delete process.env.NODE_ENV;
  process.env.CASHFREE_CLIENT_ID = 'id';
  process.env.CASHFREE_CLIENT_SECRET = 'secret';

  delete process.env.WEB_ORIGIN;
  assert.equal(readCashfreeConfig()?.siteOrigin, undefined);
  process.env.WEB_ORIGIN = 'https://www.example.in/';
  assert.equal(readCashfreeConfig()?.siteOrigin, 'https://www.example.in');
  for (const bad of ['http://www.example.in', 'www.example.in', 'javascript:alert(1)']) {
    process.env.WEB_ORIGIN = bad;
    assert.equal(readCashfreeConfig()?.siteOrigin, undefined, bad);
  }
});

test('a refund webhook says how the refund ended, in our words', () => {
  const event = (status: string) => ({
    data: { refund: { cf_refund_id: 11325632, refund_id: 'rfab12', refund_status: status } },
    type: 'REFUND_STATUS_WEBHOOK',
  });

  assert.deepEqual(refundUpdateIn(event('SUCCESS')), {
    cfRefundId: '11325632',
    description: null,
    refundId: 'rfab12',
    state: 'succeeded',
  });
  assert.equal(refundUpdateIn(event('CANCELLED'))?.state, 'failed');
  assert.equal(refundUpdateIn(event('ONHOLD'))?.state, 'pending');
  // Not a refund event, or one with no id of ours: nothing to settle.
  assert.equal(refundUpdateIn({ ...event('SUCCESS'), type: 'PAYMENT_SUCCESS_WEBHOOK' }), null);
  assert.equal(refundUpdateIn({ data: { refund: {} }, type: 'REFUND_STATUS_WEBHOOK' }), null);
  assert.equal(refundUpdateIn(null), null);
});
