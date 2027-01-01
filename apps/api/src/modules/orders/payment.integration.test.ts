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

/** Ordering is open: ordering-switch.routes.test.ts covers it closed. */
const OPEN = { isOpen: async () => true };

/**
 * The money path against real Postgres and the real migrations: the payment
 * SQL, the stock it takes, and every way a payment can be reported — the
 * browser, Cashfree's webhook, and the reconciler that asks Cashfree itself.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const CLIENT_SECRET = 'test-client-secret';
process.env.CASHFREE_CLIENT_ID = 'TEST-integration';
process.env.CASHFREE_CLIENT_SECRET = CLIENT_SECRET;

/** The order's total: ₹2,560, as Cashfree writes amounts. */
const TOTAL_RUPEES = 2560;
const PAID = { amountPaise: 256000, paymentId: 'pay_1' };

/** One user, one counted offer of 40, one order for 5 awaiting payment as `cf_A`. */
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
      total_paise, payment_status, gateway_order_id, updated_at)
    values ('${userId}', 'BB-0001', 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
      200000, 56000, 0, 256000, '${status}', ${status === 'pending' ? `'cf_A'` : 'null'},
      now() - interval '${minutesAgo} minutes') returning id`);
  await pg.exec(`insert into orders.order_items (order_id, offer_id, sku_id, name, sku_code, unit,
      unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise)
    values ('${orderId}', '${offerId}', '${skuId}', 'OPC 53', 'CEM-1', 'bag', 40000, 2800, 5, 200000, 56000)`);

  const service = new OrdersService(new OrdersRepository(db as never));
  const state = async () =>
    (
      await pg.query<{
        payment_status: string;
        gateway_order_id: string | null;
        gateway_payment_id: string | null;
        stock_qty: number;
      }>(
        `select o.payment_status, o.gateway_order_id, o.gateway_payment_id, f.stock_qty
           from orders.orders o, catalogue.offers f where f.id = '${offerId}'`,
      )
    ).rows[0]!;
  return { offerId, pg, service, state, userId };
}

interface Call {
  body: unknown;
  method: string;
  url: string;
}

/** Replaces fetch for one test, so Cashfree is never really called. */
function stubCashfree(t: test.TestContext, answer: (call: Call) => unknown) {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = {
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      method: init?.method ?? 'GET',
      url: String(input),
    };
    calls.push(call);
    return new Response(JSON.stringify(await answer(call)), { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

/** Cashfree's answer to "what payments does this order have". */
const payments = (...list: Array<{ id: string | number; status: string; rupees?: number }>) =>
  list.map((p) => ({
    cf_payment_id: p.id,
    payment_amount: p.rupees ?? TOTAL_RUPEES,
    payment_status: p.status,
  }));

test('a confirmation Cashfree backs marks the order paid and takes the stock once', async (t) => {
  const { service, state, userId } = await setup();
  stubCashfree(t, () =>
    payments({ id: 'pay_0', status: 'FAILED' }, { id: 1234, status: 'SUCCESS' }),
  );

  const order = await service.confirmPayment({ orderCode: 'BB-0001' }, userId);

  assert.equal(order.paymentStatus, 'paid');
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    gateway_order_id: 'cf_A',
    // Older webhook versions send the id as a number; it is stored as text.
    gateway_payment_id: '1234',
    stock_qty: 35,
  });
  // The same confirmation again is still true, and takes no more stock.
  assert.equal(
    (await service.confirmPayment({ orderCode: 'BB-0001' }, userId)).paymentStatus,
    'paid',
  );
  assert.equal((await state()).stock_qty, 35);
});

test('a confirmation Cashfree has no successful payment for is refused', async (t) => {
  // The browser saying "done" is not money. Without Cashfree's word, nothing changes.
  const { service, state, userId } = await setup();
  stubCashfree(t, () => payments({ id: 'pay_0', status: 'USER_DROPPED' }));

  await assert.rejects(
    () => service.confirmPayment({ orderCode: 'BB-0001' }, userId),
    /could not verify/,
  );
  assert.equal((await state()).payment_status, 'pending');
});

test('a confirmation while a payment is still in progress is not answered as unpaid', async (t) => {
  // A UPI request the buyer has not approved yet, or one their bank is still
  // processing. Cashfree has no successful payment, but money may yet move.
  // NOT_ATTEMPTED is an attempt the bank has not acknowledged yet, and a
  // status Cashfree adds later must not read as unpaid either.
  const { service, state, userId } = await setup();
  let status = '';
  stubCashfree(t, () => payments({ id: 'pay_0', status: 'FAILED' }, { id: 'pay_1', status }));
  for (status of ['PENDING', 'NOT_ATTEMPTED', 'SOMETHING_NEW']) {
    await assert.rejects(
      () => service.confirmPayment({ orderCode: 'BB-0001' }, userId),
      { statusCode: 409, code: 'PAYMENT_PENDING' },
      status,
    );
  }
  assert.equal((await state()).payment_status, 'pending');
});

test('only payments that ended without money are answered as unpaid', async (t) => {
  const { service, userId } = await setup();
  stubCashfree(t, () =>
    payments(
      { id: 'pay_0', status: 'FAILED' },
      { id: 'pay_1', status: 'USER_DROPPED' },
      { id: 'pay_3', status: 'CANCELLED' },
      { id: 'pay_4', status: 'VOID' },
    ),
  );

  await assert.rejects(() => service.confirmPayment({ orderCode: 'BB-0001' }, userId), {
    statusCode: 402,
    code: 'PAYMENT_NOT_VERIFIED',
  });
});

test('an order with no payment attempt at all is answered as unpaid', async (t) => {
  // The buyer opened the checkout and closed it without choosing a method.
  const { service, userId } = await setup();
  stubCashfree(t, () => []);

  await assert.rejects(() => service.confirmPayment({ orderCode: 'BB-0001' }, userId), {
    statusCode: 402,
  });
});

test('a payment for less than the order does not mark it paid', async (t) => {
  const { service, state, userId } = await setup();
  stubCashfree(t, () => payments({ id: 'pay_1', status: 'SUCCESS', rupees: 1 }));

  await assert.rejects(
    () => service.confirmPayment({ orderCode: 'BB-0001' }, userId),
    /does not match/,
  );
  assert.equal(await service.recordWebhookPayment('cf_A', { ...PAID, amountPaise: 100 }), false);
  assert.equal((await state()).payment_status, 'pending');
});

test("the buyer's confirmation after the webhook got there first is answered as paid", async (t) => {
  // The order the webhook makes likely: if this answered with an error, the
  // checkout page would tell a buyer who paid that nothing was taken.
  const { service, userId } = await setup();
  await service.recordWebhookPayment('cf_A', PAID);
  const calls = stubCashfree(t, () => assert.fail('a paid order needs no lookup'));

  const order = await service.confirmPayment({ orderCode: 'BB-0001' }, userId);

  assert.equal(order.paymentStatus, 'paid');
  assert.equal(calls.length, 0);
});

test("a confirmation for someone else's order is refused", async (t) => {
  const { service } = await setup();
  stubCashfree(t, () => payments({ id: 'pay_1', status: 'SUCCESS' }));

  await assert.rejects(
    () => service.confirmPayment({ orderCode: 'BB-0001' }, '00000000-0000-0000-0000-000000000000'),
    /No such order/,
  );
});

test('a webhook records the payment the browser never reported, once', async () => {
  const { service, state } = await setup();

  assert.equal(await service.recordWebhookPayment('cf_A', PAID), true);
  assert.equal(await service.recordWebhookPayment('cf_A', PAID), false);
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    gateway_order_id: 'cf_A',
    gateway_payment_id: 'pay_1',
    stock_qty: 35,
  });
});

test('a second "Pay" reuses the open Cashfree order, so a payment in the first window still counts', async (t) => {
  const { service, state, userId } = await setup('pending');
  const calls = stubCashfree(t, () => ({
    order_id: 'cf_A',
    order_status: 'ACTIVE',
    payment_session_id: 'session_A',
  }));

  const intent = await service.startPayment('BB-0001', userId, true);

  assert.equal(intent.paymentSessionId, 'session_A');
  assert.equal(intent.isTestMode, true);
  assert.deepEqual(
    calls.map((c) => c.method),
    ['GET'],
  );
  assert.equal(await service.recordWebhookPayment('cf_A', PAID), true);
  assert.equal((await state()).payment_status, 'paid');
});

test('an expired Cashfree order is replaced by a new one', async (t) => {
  const { service, state, userId } = await setup('pending');
  const calls = stubCashfree(t, (call) =>
    call.method === 'GET'
      ? { order_id: 'cf_A', order_status: 'EXPIRED', payment_session_id: 'session_A' }
      : {
          order_id: (call.body as { order_id: string }).order_id,
          order_status: 'ACTIVE',
          payment_session_id: 'session_B',
        },
  );

  const intent = await service.startPayment('BB-0001', userId, true);

  assert.equal(intent.paymentSessionId, 'session_B');
  const created = calls.find((c) => c.method === 'POST')!.body as { order_id: string };
  assert.match(created.order_id, /^BB-0001-[0-9a-f]{6}$/);
  assert.equal((await state()).gateway_order_id, created.order_id);
});

test('a "Pay" that loses a race to another one opens nothing the buyer could pay', async (t) => {
  const { pg, service, state, userId } = await setup('pending');
  stubCashfree(t, async (call) => {
    if (call.method === 'GET') {
      return { order_id: 'cf_A', order_status: 'EXPIRED', payment_session_id: 'session_A' };
    }
    // The other press records its own Cashfree order while this one is opening.
    await pg.exec(`update orders.orders set gateway_order_id = 'cf_other'`);
    return {
      order_id: (call.body as { order_id: string }).order_id,
      order_status: 'ACTIVE',
      payment_session_id: 'session_lost',
    };
  });

  await assert.rejects(() => service.startPayment('BB-0001', userId, true), /already open/);
  assert.equal((await state()).gateway_order_id, 'cf_other');
});

test('"Pay" on an order Cashfree already has paid records it instead of charging again', async (t) => {
  const { service, state, userId } = await setup('pending');
  stubCashfree(t, (call) =>
    call.url.endsWith('/payments')
      ? payments({ id: 'pay_1', status: 'SUCCESS' })
      : { order_id: 'cf_A', order_status: 'PAID', payment_session_id: 'session_A' },
  );

  await assert.rejects(() => service.startPayment('BB-0001', userId, true), /already been paid/);
  assert.equal((await state()).payment_status, 'paid');
});

test('while ordering is closed, no payment opens, new or already started', async (t) => {
  const calls = stubCashfree(t, () => ({
    order_id: 'cf_A',
    order_status: 'ACTIVE',
    payment_session_id: 'session_A',
  }));
  for (const paymentStatus of ['unpaid', 'pending'] as const) {
    const { service, state, userId } = await setup(paymentStatus);
    await assert.rejects(() => service.startPayment('BB-0001', userId, false), {
      code: 'ORDERING_CLOSED',
    });
    assert.equal((await state()).payment_status, paymentStatus);
  }
  assert.deepEqual(
    calls.map((call) => call.method),
    ['GET'],
  );
});

test('while ordering is closed, an order Cashfree has been paid for still says so', async (t) => {
  const { service, state, userId } = await setup('pending');
  stubCashfree(t, (call) =>
    call.url.endsWith('/payments')
      ? payments({ id: 'pay_1', status: 'SUCCESS' })
      : { order_id: 'cf_A', order_status: 'PAID', payment_session_id: 'session_A' },
  );

  await assert.rejects(() => service.startPayment('BB-0001', userId, false), {
    code: 'ALREADY_PAID',
  });
  assert.equal((await state()).payment_status, 'paid');
  // And again, from our own record.
  await assert.rejects(() => service.startPayment('BB-0001', userId, false), {
    code: 'ALREADY_PAID',
  });
});

test('the first "Pay" opens a Cashfree order for the stored amount', async (t) => {
  const { service, state, userId } = await setup('unpaid');
  const calls = stubCashfree(t, (call) => ({
    order_id: (call.body as { order_id: string }).order_id,
    order_status: 'ACTIVE',
    payment_session_id: 'session_B',
  }));

  const before = Date.now();
  const intent = await service.startPayment('BB-0001', userId, true);

  assert.equal(intent.paymentSessionId, 'session_B');
  assert.equal(intent.amountPaise, 256000);
  assert.equal(calls.length, 1);
  const sent = calls[0]!;
  assert.equal(sent.method, 'POST');
  assert.equal(sent.url, 'https://sandbox.cashfree.com/pg/orders');
  assert.deepEqual(
    {
      amount: (sent.body as { order_amount: number }).order_amount,
      customer: (sent.body as { customer_details: unknown }).customer_details,
    },
    {
      amount: TOTAL_RUPEES,
      customer: { customer_id: userId.replaceAll('-', ''), customer_phone: '9800000001' },
    },
  );
  assert.equal((await state()).gateway_order_id, (sent.body as { order_id: string }).order_id);
  // An abandoned payment window closes itself after 30 minutes.
  const expiresAt = Date.parse((sent.body as { order_expiry_time: string }).order_expiry_time);
  assert.equal(Math.round((expiresAt - before) / 60_000), 30);
});

test('Cashfree is told where to send the buyer back to, once the site address is set', async (t) => {
  const saved = process.env.WEB_ORIGIN;
  t.after(() => {
    if (saved === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = saved;
  });
  const { service, userId } = await setup('unpaid');
  const calls = stubCashfree(t, (call) => ({
    order_id: (call.body as { order_id: string }).order_id,
    order_status: 'ACTIVE',
    payment_session_id: 'session_B',
  }));

  delete process.env.WEB_ORIGIN;
  await service.startPayment('BB-0001', userId, true);
  assert.equal((calls[0]!.body as { order_meta?: unknown }).order_meta, undefined);

  // Another order, with the site address set.
  calls.length = 0;
  process.env.WEB_ORIGIN = 'https://www.example.in';
  const { service: again, userId: buyer } = await setup('unpaid');
  await again.startPayment('BB-0001', buyer, true);
  assert.deepEqual((calls[0]!.body as { order_meta?: unknown }).order_meta, {
    // A page the website has: the buyer's orders. It has none for one order.
    return_url: 'https://www.example.in/account/orders',
  });
});

test('a lost webhook is found even behind more abandoned payments than one run asks about', async (t) => {
  const { pg, service, userId } = await setup('pending', 20);
  // Sixty abandoned checkouts, all older than BB-0001, which is the one paid.
  await pg.exec(`insert into orders.orders (user_id, order_code, delivery_name, delivery_phone,
      delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
      total_paise, payment_status, gateway_order_id, updated_at)
    select '${userId}', 'BB-X' || n, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
      200000, 56000, 0, 256000, 'pending', 'cf_X' || n, now() - interval '1 hour' - n * interval '1 minute'
      from generate_series(1, 60) as n`);
  stubCashfree(t, (call) =>
    call.url.includes('/orders/cf_A/') ? payments({ id: 'pay_9', status: 'SUCCESS' }) : [],
  );

  let recorded = 0;
  for (let run = 0; run < 12 && recorded === 0; run += 1) {
    recorded = (await service.reconcilePendingPayments()).recorded;
  }
  // Oldest-first, every run asked about the same fifty and never reached it.
  assert.equal(recorded, 1);
});

test('the reconciler records a successful payment nobody reported', async (t) => {
  const { service, state } = await setup('pending', 20);
  stubCashfree(t, () =>
    payments({ id: 'pay_failed', status: 'FAILED' }, { id: 'pay_9', status: 'SUCCESS' }),
  );

  assert.deepEqual(await service.reconcilePendingPayments(), {
    checked: 1,
    failures: [],
    recorded: 1,
  });
  assert.deepEqual(await state(), {
    payment_status: 'paid',
    gateway_order_id: 'cf_A',
    gateway_payment_id: 'pay_9',
    stock_qty: 35,
  });
  // Nothing left pending: a second run asks Cashfree about nothing.
  assert.deepEqual(await service.reconcilePendingPayments(), {
    checked: 0,
    failures: [],
    recorded: 0,
  });
});

test('one order Cashfree keeps failing on does not stop the reconciler recording the others', async (t) => {
  const { pg, service, userId } = await setup('pending', 20);
  // Older, so asked about first: before the fix its error ended the whole run.
  await pg.exec(`insert into orders.orders (user_id, order_code, delivery_name, delivery_phone,
      delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
      total_paise, payment_status, gateway_order_id, updated_at)
    values ('${userId}', 'BB-0002', 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
      200000, 56000, 0, 256000, 'pending', 'cf_Z', now() - interval '30 minutes')`);
  stubCashfree(t, (call) => {
    if (call.url.includes('/orders/cf_Z/')) throw new Error('connection reset');
    return payments({ id: 'pay_9', status: 'SUCCESS' });
  });

  const result = await service.reconcilePendingPayments();

  assert.equal(result.checked, 2);
  assert.equal(result.recorded, 1);
  assert.deepEqual(
    result.failures.map((failure) => failure.id),
    ['cf_Z'],
  );
  const statuses = (
    await pg.query<{ order_code: string; payment_status: string }>(
      `select order_code, payment_status from orders.orders order by order_code`,
    )
  ).rows;
  assert.deepEqual(statuses, [
    { order_code: 'BB-0001', payment_status: 'paid' },
    { order_code: 'BB-0002', payment_status: 'pending' },
  ]);
});

test('the reconciler leaves a payment that is still in progress alone', async (t) => {
  const { service, state } = await setup('pending', 5);
  const calls = stubCashfree(t, () => []);

  assert.deepEqual(await service.reconcilePendingPayments(), {
    checked: 0,
    failures: [],
    recorded: 0,
  });
  assert.equal(calls.length, 0);
  assert.equal((await state()).payment_status, 'pending');
});

test('the webhook route believes only a payload signed with the client secret', async (t) => {
  const { service, state } = await setup();
  const identity = { requireUser: async () => assert.fail('the webhook has no session') };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(service, identity as never, { categories: async () => [] } as never, OPEN),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const event = (type: string, status: string, amount = '2560.00') =>
    // Written by hand, as Cashfree sends it: 2560.00, not 2560. The signature
    // covers these exact bytes.
    `{"data":{"order":{"order_id":"cf_A","order_amount":${amount}},"payment":{"cf_payment_id":"pay_1","payment_status":"${status}","payment_amount":${amount}}},"type":"${type}"}`;
  const timestamp = '1746427759733';
  const post = (body: string, secret: string) =>
    fetch(`http://127.0.0.1:${address.port}/v1/payments/cashfree/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-webhook-signature': createHmac('sha256', secret)
          .update(timestamp + body)
          .digest('base64'),
        'x-webhook-timestamp': timestamp,
      },
      body,
    });
  const success = event('PAYMENT_SUCCESS_WEBHOOK', 'SUCCESS');

  delete process.env.CASHFREE_CLIENT_SECRET;
  t.after(() => {
    process.env.CASHFREE_CLIENT_SECRET = CLIENT_SECRET;
  });
  assert.equal((await post(success, CLIENT_SECRET)).status, 503);

  process.env.CASHFREE_CLIENT_SECRET = CLIENT_SECRET;
  assert.equal((await post(success, 'a-guess')).status, 400);
  assert.equal((await state()).payment_status, 'pending');

  // Signed and genuine, but not a payment that succeeded: acknowledged, ignored.
  assert.equal((await post(event('PAYMENT_FAILED_WEBHOOK', 'FAILED'), CLIENT_SECRET)).status, 200);
  assert.equal((await state()).payment_status, 'pending');

  assert.equal((await post(success, CLIENT_SECRET)).status, 200);
  assert.equal((await state()).payment_status, 'paid');
  // Cashfree retries: a repeat is acknowledged and changes nothing.
  assert.equal((await post(success, CLIENT_SECRET)).status, 200);
  assert.equal((await state()).stock_qty, 35);
});

test('a webhook registered with a trailing slash still verifies', async (t) => {
  const { service, state } = await setup();
  const identity = { requireUser: async () => assert.fail('the webhook has no session') };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(service, identity as never, { categories: async () => [] } as never, OPEN),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const body = `{"data":{"order":{"order_id":"cf_A","order_amount":2560.00},"payment":{"cf_payment_id":"pay_1","payment_status":"SUCCESS","payment_amount":2560.00}},"type":"PAYMENT_SUCCESS_WEBHOOK"}`;
  const timestamp = '1746427759733';
  const response = await fetch(`http://127.0.0.1:${address.port}/v1/payments/cashfree/webhook/`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-webhook-signature': createHmac('sha256', CLIENT_SECRET)
        .update(timestamp + body)
        .digest('base64'),
      'x-webhook-timestamp': timestamp,
    },
    body,
  });

  assert.equal(response.status, 200);
  assert.equal((await state()).payment_status, 'paid');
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
