import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from './orders.repository.js';
import { createOrdersRouter } from './orders.routes.js';
import { OrdersService } from './orders.service.js';

/**
 * The money path against real Postgres and the real migrations: the payment
 * SQL, the stock it takes, and every way a payment can be reported — the
 * browser, Razorpay's webhook, and the reconciler that asks Razorpay itself.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const KEY_SECRET = 'test-key-secret';
const WEBHOOK_SECRET = 'test-webhook-secret';
process.env.RAZORPAY_KEY_ID = 'rzp_test_integration';
process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;

/** One user, one counted offer of 40, one order for 5 awaiting payment as `order_A`. */
async function setup(status: 'unpaid' | 'pending' = 'pending', minutesAgo = 0) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const userId = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pg.exec(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(`insert into catalogue.offers (sku_id, price_paise, stock_qty)
    values ('${skuId}', 40000, 40) returning id`);
  const orderId =
    await one(`insert into orders.orders (user_id, order_code, delivery_name, delivery_phone,
      delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
      total_paise, payment_status, razorpay_order_id, updated_at)
    values ('${userId}', 'BB-0001', 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
      200000, 56000, 0, 256000, '${status}', ${status === 'pending' ? `'order_A'` : 'null'},
      now() - interval '${minutesAgo} minutes') returning id`);
  await pg.exec(`insert into orders.order_items (order_id, offer_id, sku_id, name, sku_code, unit,
      unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise)
    values ('${orderId}', '${offerId}', '${skuId}', 'OPC 53', 'CEM-1', 'bag', 40000, 2800, 5, 200000, 56000)`);

  const service = new OrdersService(new OrdersRepository(db as never));
  const state = async () =>
    (
      await pg.query<{
        payment_status: string;
        razorpay_order_id: string | null;
        razorpay_payment_id: string | null;
        stock_qty: number;
      }>(
        `select o.payment_status, o.razorpay_order_id, o.razorpay_payment_id, f.stock_qty
           from orders.orders o, catalogue.offers f where f.id = '${offerId}'`,
      )
    ).rows[0]!;
  return { offerId, pg, service, state, userId };
}

const browserSignature = (orderId: string, paymentId: string) =>
  createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

/** Replaces fetch for one test, so Razorpay is never really called. */
function stubRazorpay(t: test.TestContext, answer: (url: string) => unknown) {
  const calls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    return new Response(JSON.stringify(answer(url)), { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

test('a verified browser confirmation marks the order paid and takes the stock once', async () => {
  const { service, state, userId } = await setup();
  const input = {
    razorpayOrderId: 'order_A',
    razorpayPaymentId: 'pay_1',
    razorpaySignature: browserSignature('order_A', 'pay_1'),
  };

  const order = await service.confirmPayment(input, userId);

  assert.equal(order.paymentStatus, 'paid');
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    razorpay_order_id: 'order_A',
    razorpay_payment_id: 'pay_1',
    stock_qty: 35,
  });
  // The same success reported again is still true, and takes no more stock.
  assert.equal((await service.confirmPayment(input, userId)).paymentStatus, 'paid');
  assert.equal((await state()).stock_qty, 35);
});

test("the buyer's confirmation after the webhook got there first is answered as paid", async () => {
  // The order the webhook makes likely: if this answered with an error, the
  // checkout page would tell a buyer who paid that nothing was taken.
  const { service, userId } = await setup();
  await service.recordWebhookPayment('order_A', 'pay_1');

  const order = await service.confirmPayment(
    {
      razorpayOrderId: 'order_A',
      razorpayPaymentId: 'pay_1',
      razorpaySignature: browserSignature('order_A', 'pay_1'),
    },
    userId,
  );

  assert.equal(order.paymentStatus, 'paid');
});

test('a confirmation for an order that is not awaiting this payment is refused', async () => {
  const { service, userId } = await setup();
  await service.recordWebhookPayment('order_A', 'pay_1');

  await assert.rejects(
    () =>
      service.confirmPayment(
        {
          razorpayOrderId: 'order_A',
          razorpayPaymentId: 'pay_other',
          razorpaySignature: browserSignature('order_A', 'pay_other'),
        },
        userId,
      ),
    /does not match/,
  );
});

test('a webhook records the payment the browser never reported, once', async () => {
  const { service, state } = await setup();

  assert.equal(await service.recordWebhookPayment('order_A', 'pay_1'), true);
  assert.equal(await service.recordWebhookPayment('order_A', 'pay_1'), false);
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    razorpay_order_id: 'order_A',
    razorpay_payment_id: 'pay_1',
    stock_qty: 35,
  });
});

test('a second "Pay" reuses the open Razorpay order, so a payment in the first window still counts', async (t) => {
  const { service, state, userId } = await setup('pending');
  const calls = stubRazorpay(t, () => ({ id: 'order_B', amount: 256000, currency: 'INR' }));

  const intent = await service.startPayment('BB-0001', userId);

  assert.equal(intent.razorpayOrderId, 'order_A');
  assert.equal(calls.length, 0);
  assert.equal(await service.recordWebhookPayment('order_A', 'pay_1'), true);
  assert.equal((await state()).payment_status, 'paid');
});

test('the first "Pay" opens a Razorpay order for the stored amount', async (t) => {
  const { service, state, userId } = await setup('unpaid');
  const calls = stubRazorpay(t, () => ({ id: 'order_B', amount: 256000, currency: 'INR' }));

  const intent = await service.startPayment('BB-0001', userId);

  assert.equal(intent.razorpayOrderId, 'order_B');
  assert.equal(intent.amountPaise, 256000);
  assert.equal(calls.length, 1);
  assert.equal((await state()).razorpay_order_id, 'order_B');
});

test('the reconciler records a captured payment nobody reported', async (t) => {
  const { service, state } = await setup('pending', 20);
  stubRazorpay(t, () => ({
    items: [
      { id: 'pay_failed', status: 'failed' },
      { id: 'pay_9', status: 'captured' },
    ],
  }));

  assert.deepEqual(await service.reconcilePendingPayments(), { checked: 1, recorded: 1 });
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    razorpay_order_id: 'order_A',
    razorpay_payment_id: 'pay_9',
    stock_qty: 35,
  });
  // Nothing left pending: a second run asks Razorpay about nothing.
  assert.deepEqual(await service.reconcilePendingPayments(), { checked: 0, recorded: 0 });
});

test('the reconciler leaves a payment that is still in progress alone', async (t) => {
  const { service, state } = await setup('pending', 5);
  const calls = stubRazorpay(t, () => ({ items: [] }));

  assert.deepEqual(await service.reconcilePendingPayments(), { checked: 0, recorded: 0 });
  assert.equal(calls.length, 0);
  assert.equal((await state()).payment_status, 'pending');
});

test('the webhook route believes only a payload signed with the webhook secret', async (t) => {
  const { service, state } = await setup();
  const identity = { requireUser: async () => assert.fail('the webhook has no session') };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(service, identity as never, { categories: async () => [] } as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const body = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_1', order_id: 'order_A', status: 'captured' } } },
  });
  const post = (signature: string) =>
    fetch(`http://127.0.0.1:${address.port}/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature },
      body,
    });
  const sign = (secret: string) => createHmac('sha256', secret).update(body).digest('hex');

  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal((await post(sign(WEBHOOK_SECRET))).status, 503);

  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  t.after(() => delete process.env.RAZORPAY_WEBHOOK_SECRET);
  assert.equal((await post(sign('a-guess'))).status, 400);
  assert.equal((await state()).payment_status, 'pending');

  assert.equal((await post(sign(WEBHOOK_SECRET))).status, 200);
  assert.equal((await state()).payment_status, 'paid');
  // Razorpay retries: a repeat is acknowledged and changes nothing.
  assert.equal((await post(sign(WEBHOOK_SECRET))).status, 200);
  assert.equal((await state()).stock_qty, 35);
});

test('placing the same checkout attempt twice returns the first order, not a second one', async () => {
  const { offerId, pg, service, userId } = await setup('unpaid');
  const basket = {
    items: [{ offerId, quantity: 2 }],
    deliveryName: 'Asha',
    deliveryPhone: '9800000001',
    deliveryPincode: '580020',
    deliveryAddress: '12 Station Road, Dharwad',
    deliverySlot: 'morning',
  };
  const count = async () =>
    (await pg.query<{ n: number }>(`select count(*)::int n from orders.orders`)).rows[0]!.n;
  const before = await count();

  const first = await service.place(basket, userId, 'attempt-1234');
  const retry = await service.place(basket, userId, 'attempt-1234');
  const another = await service.place(basket, userId, 'attempt-5678');

  assert.equal(retry.orderCode, first.orderCode);
  assert.notEqual(another.orderCode, first.orderCode);
  assert.equal(await count(), before + 2);
});
