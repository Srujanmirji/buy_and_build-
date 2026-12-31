import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { createOrdersRouter, PAYMENT_WEBHOOK_PATH } from './orders.routes.js';

/** Ordering is open: ordering-switch.routes.test.ts covers it closed. */
const OPEN = { isOpen: async () => true };

/**
 * A membership event arrives on the same signed webhook as payments. It must
 * be signed, and even then it only names a subscription: whatever the body
 * claims about its status is never acted on.
 */
const SECRET = 'test-client-secret';
process.env.CASHFREE_CLIENT_ID = 'TEST-webhook';
process.env.CASHFREE_CLIENT_SECRET = SECRET;

async function serve(t: test.TestContext) {
  const looked: string[] = [];
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(
      { recordWebhookPayment: async () => undefined } as never,
      { requireUser: async () => ({ id: 'u' }) } as never,
      { categories: async () => [] } as never,
      OPEN,
      undefined,
      undefined,
      undefined,
      { recordWebhook: async (id: string) => void looked.push(id) },
    ),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const send = async (body: string, signWith = SECRET) => {
    const timestamp = '1746427759733';
    const response = await fetch(`http://127.0.0.1:${address.port}${PAYMENT_WEBHOOK_PATH}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-webhook-signature': createHmac('sha256', signWith)
          .update(timestamp + body)
          .digest('base64'),
        'x-webhook-timestamp': timestamp,
      },
      body,
    });
    return response.status;
  };
  return { looked, send };
}

const EVENT = JSON.stringify({
  type: 'SUBSCRIPTION_STATUS_CHANGED',
  data: { subscription_details: { subscription_id: 'bnb_sub_1', subscription_status: 'ACTIVE' } },
});

test('a signed subscription event makes the server look at that subscription', async (t) => {
  const { looked, send } = await serve(t);

  assert.equal(await send(EVENT), 200);
  assert.deepEqual(looked, ['bnb_sub_1']);
});

test('an event signed with the wrong secret is refused and looks at nothing', async (t) => {
  const { looked, send } = await serve(t);

  assert.equal(await send(EVENT, 'a-guess'), 400);
  assert.deepEqual(looked, []);
});

test('a payment event does not touch memberships', async (t) => {
  const { looked, send } = await serve(t);

  const body = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { subscription_id: 'x' } });
  assert.equal(await send(body), 200);
  assert.deepEqual(looked, []);
});
