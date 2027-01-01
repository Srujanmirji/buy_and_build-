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
import { AdminRepository } from '../admin/admin.repository.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from './orders.repository.js';
import { createOrdersRouter } from './orders.routes.js';
import { OrdersService } from './orders.service.js';
import { RefundsRepository } from './refunds.repository.js';
import { RefundsService } from './refunds.service.js';

/** Ordering is open: ordering-switch.routes.test.ts covers it closed. */
const OPEN = { isOpen: async () => true };

/**
 * Refunds against real Postgres and the real migrations: the cap on how much
 * can go back, the order turning refunded, and every way Cashfree's answer
 * arrives — on the request, by webhook, and when the reconciler asks.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const CLIENT_SECRET = 'test-client-secret';
/** The real fetch, for calling our own test server while Cashfree's is stubbed. */
const realFetch = globalThis.fetch;
process.env.CASHFREE_CLIENT_ID = 'TEST-refunds';
process.env.CASHFREE_CLIENT_SECRET = CLIENT_SECRET;

let refundIds = 0;
/** A fresh refund id, as the admin form picks once per refund. */
const newRefundId = () => `rftest${String((refundIds += 1)).padStart(6, '0')}`;

/** ₹2,560, paid through Cashfree order `cf_A`. */
const TOTAL_PAISE = 256000;

async function setup(paymentStatus: 'paid' | 'unpaid' = 'paid') {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const buyerId = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const adminId = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  const paid = paymentStatus === 'paid';
  await pg.exec(`insert into orders.orders (user_id, order_code, delivery_name, delivery_phone,
      delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
      total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at)
    values ('${buyerId}', 'BB-0001', 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
      200000, 56000, 0, ${TOTAL_PAISE}, '${paymentStatus}', ${paid ? `'cf_A'` : 'null'},
      ${paid ? `'pay_1'` : 'null'}, ${paid ? 'now()' : 'null'})`);

  const service = new RefundsService(new RefundsRepository(db as never));
  const orderStatus = async () =>
    (await pg.query<{ payment_status: string }>(`select payment_status from orders.orders`))
      .rows[0]!.payment_status;
  const rows = async () =>
    (
      await pg.query<{ amount_paise: string; refund_id: string; status: string }>(
        `select amount_paise, refund_id, status from orders.refunds order by created_at`,
      )
    ).rows;
  return { adminId, db, orderStatus, pg, rows, service };
}

interface Call {
  body: { refund_amount?: number; refund_id?: string } | undefined;
  method: string;
  url: string;
}

/** Replaces fetch for one test, so Cashfree is never really called. */
function stubCashfree(
  t: test.TestContext,
  answer: (call: Call) => { body: unknown; status?: number },
) {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = {
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      method: init?.method ?? 'GET',
      url: String(input),
    };
    calls.push(call);
    const { body, status = 200 } = answer(call);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

/** Cashfree's description of a refund, echoing back the id it was opened with. */
const cfRefund = (call: Call, status: string) => ({
  body: {
    cf_refund_id: 778,
    refund_id: call.body?.refund_id ?? call.url.split('/').pop(),
    refund_status: status,
    status_description: status === 'CANCELLED' ? 'Bank refused it' : 'ok',
  },
});

test('a full refund that Cashfree completes marks the order refunded', async (t) => {
  const { adminId, orderStatus, service } = await setup();
  const calls = stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  const refund = await service.refund(
    'BB-0001',
    { amountPaise: TOTAL_PAISE, reason: 'Cement arrived damaged', refundId: newRefundId() },
    adminId,
  );

  assert.equal(refund.status, 'succeeded');
  assert.equal(await orderStatus(), 'refunded');
  assert.equal(calls.length, 1);
  assert.match(calls[0]!.url, /\/orders\/cf_A\/refunds$/);
  // Rupees, as Cashfree takes them; the id is letters and digits only.
  assert.equal(calls[0]!.body?.refund_amount, 2560);
  assert.match(calls[0]!.body?.refund_id ?? '', /^[a-z0-9]{3,40}$/);
});

test('a partial refund leaves the order paid, and the rest stays refundable', async (t) => {
  const { adminId, orderStatus, service } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await service.refund(
    'BB-0001',
    { amountPaise: 56000, reason: 'One bag short', refundId: newRefundId() },
    adminId,
  );
  assert.equal(await orderStatus(), 'paid');

  await service.refund(
    'BB-0001',
    { amountPaise: 200000, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  assert.equal(await orderStatus(), 'refunded');
});

test('more than is left to refund is refused before Cashfree is asked', async (t) => {
  const { adminId, rows, service } = await setup();
  const calls = stubCashfree(t, (call) => cfRefund(call, 'PENDING'));

  await service.refund(
    'BB-0001',
    { amountPaise: 200000, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  // 200000 is still pending, so only 56000 is left.
  await assert.rejects(
    () =>
      service.refund(
        'BB-0001',
        { amountPaise: 56001, reason: 'And a bit more', refundId: newRefundId() },
        adminId,
      ),
    /more than is left to refund \(56000 paise\)/,
  );
  assert.equal(calls.length, 1);
  assert.equal((await rows()).length, 1);
});

test('two refunds asked for at once cannot together pass what was paid', async (t) => {
  const { adminId, rows, service } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'PENDING'));

  const results = await Promise.allSettled([
    service.refund(
      'BB-0001',
      { amountPaise: 200000, reason: 'Duplicate click', refundId: newRefundId() },
      adminId,
    ),
    service.refund(
      'BB-0001',
      { amountPaise: 200000, reason: 'Duplicate click', refundId: newRefundId() },
      adminId,
    ),
  ]);

  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal((await rows()).length, 1);
});

test('a refund Cashfree refuses is failed, and the amount can be refunded again', async (t) => {
  const { adminId, orderStatus, rows, service } = await setup();
  let refuse = true;
  stubCashfree(t, (call) =>
    refuse
      ? { body: { message: 'refund_amount is invalid' }, status: 400 }
      : cfRefund(call, 'SUCCESS'),
  );

  const failed = await service.refund(
    'BB-0001',
    { amountPaise: TOTAL_PAISE, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  assert.equal(failed.status, 'failed');
  assert.match(failed.failureReason ?? '', /refund_amount is invalid/);
  assert.equal(await orderStatus(), 'paid');

  refuse = false;
  const retried = await service.refund(
    'BB-0001',
    { amountPaise: TOTAL_PAISE, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  assert.equal(retried.status, 'succeeded');
  assert.deepEqual(
    (await rows()).map((r) => r.status),
    ['failed', 'succeeded'],
  );
});

test('a refund whose answer never came back stays pending, not failed', async (t) => {
  const { adminId, service } = await setup();
  stubCashfree(t, () => ({ body: { message: 'upstream' }, status: 502 }));

  const refund = await service.refund(
    'BB-0001',
    { amountPaise: TOTAL_PAISE, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  assert.equal(refund.status, 'pending');
});

test('only an order paid online can be refunded here', async (t) => {
  const { adminId, service } = await setup('unpaid');
  const calls = stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await assert.rejects(
    () =>
      service.refund(
        'BB-0001',
        { amountPaise: 100, reason: 'Goodwill', refundId: newRefundId() },
        adminId,
      ),
    /Only an order paid online/,
  );
  await assert.rejects(
    () =>
      service.refund(
        'BB-9999',
        { amountPaise: 100, reason: 'Goodwill', refundId: newRefundId() },
        adminId,
      ),
    /No such order/,
  );
  assert.equal(calls.length, 0);
});

test('a refund needs whole paise and a reason', async (t) => {
  const { adminId, service } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  for (const body of [
    { amountPaise: 0, reason: 'Goodwill' },
    { amountPaise: 10.5, reason: 'Goodwill' },
    { amountPaise: 100, reason: '' },
    {},
  ]) {
    await assert.rejects(() => service.refund('BB-0001', body, adminId), /whole number of paise/);
  }
});

test('the reconciler settles a pending refund from Cashfree, and fails one it never heard of', async (t) => {
  const { adminId, orderStatus, pg, rows, service } = await setup();
  let lookups = 0;
  stubCashfree(t, (call) => {
    if (call.method === 'POST') return cfRefund(call, 'PENDING');
    lookups += 1;
    return lookups === 1
      ? cfRefund(call, 'SUCCESS')
      : { body: { message: 'refund not found' }, status: 404 };
  });

  await service.refund(
    'BB-0001',
    { amountPaise: 56000, reason: 'One bag short', refundId: newRefundId() },
    adminId,
  );
  await service.refund(
    'BB-0001',
    { amountPaise: 1000, reason: 'Delivery late', refundId: newRefundId() },
    adminId,
  );
  await pg.exec(`update orders.refunds set created_at = now() - interval '1 hour'`);

  const result = await service.reconcilePendingRefunds();

  assert.deepEqual(result, { checked: 2, failures: [], settled: 2 });
  assert.deepEqual(
    (await rows()).map((r) => r.status),
    ['succeeded', 'failed'],
  );
  assert.equal(await orderStatus(), 'paid');
});

test("Cashfree's signed refund webhook settles the refund, once", async (t) => {
  const { adminId, db, orderStatus, rows, service } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'PENDING'));
  await service.refund(
    'BB-0001',
    { amountPaise: TOTAL_PAISE, reason: 'Order cancelled', refundId: newRefundId() },
    adminId,
  );
  const refundId = (await rows())[0]!.refund_id;

  const orders = new OrdersService(new OrdersRepository(db as never));
  const identity = { requireUser: async () => assert.fail('the webhook has no session') };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(
      orders,
      identity as never,
      { categories: async () => [] } as never,
      OPEN,
      undefined,
      undefined,
      service,
    ),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const port = (server.address() as { port: number }).port;

  const body = `{"data":{"refund":{"cf_refund_id":778,"refund_id":"${refundId}","order_id":"cf_A","refund_amount":2560.00,"refund_status":"SUCCESS","status_description":"Refund processed successfully"}},"type":"REFUND_STATUS_WEBHOOK"}`;
  const send = (signature?: string) => {
    const timestamp = String(Date.now());
    return realFetch(`http://127.0.0.1:${port}/v1/payments/cashfree/webhook`, {
      body,
      headers: {
        'content-type': 'application/json',
        'x-webhook-signature':
          signature ??
          createHmac('sha256', CLIENT_SECRET).update(timestamp).update(body).digest('base64'),
        'x-webhook-timestamp': timestamp,
      },
      method: 'POST',
    });
  };

  assert.equal((await send('forged')).status, 400);
  assert.equal((await rows())[0]!.status, 'pending');

  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 200);
  assert.equal((await rows())[0]!.status, 'succeeded');
  assert.equal(await orderStatus(), 'refunded');
});

test('a retried refund returns the one already opened, never a second', async (t) => {
  const { adminId, rows, service } = await setup();
  let answer: 'lost' | 'exists' | 'ok' = 'lost';
  const calls = stubCashfree(t, (call) =>
    answer === 'lost'
      ? { body: { message: 'upstream' }, status: 502 }
      : answer === 'exists'
        ? { body: { message: 'refund_id already exists' }, status: 409 }
        : cfRefund(call, 'SUCCESS'),
  );
  const body = { amountPaise: 10000, reason: 'One bag short', refundId: newRefundId() };

  // The first answer is lost: the refund may or may not exist at Cashfree.
  assert.equal((await service.refund('BB-0001', body, adminId)).status, 'pending');
  // The retry sends the same id again, so Cashfree refuses a duplicate.
  answer = 'exists';
  assert.equal((await service.refund('BB-0001', body, adminId)).status, 'pending');
  assert.deepEqual(
    calls.map((call) => call.body?.refund_id),
    [body.refundId, body.refundId],
  );

  answer = 'ok';
  await service.recordWebhookRefund({
    cfRefundId: '778',
    description: null,
    refundId: body.refundId,
    state: 'succeeded',
  });
  // Once it has ended, a retry just reports it; Cashfree is not asked again.
  assert.equal((await service.refund('BB-0001', body, adminId)).status, 'succeeded');
  assert.equal(calls.length, 2);
  assert.equal((await rows()).length, 1);

  await assert.rejects(
    () => service.refund('BB-0001', { ...body, amountPaise: 20000 }, adminId),
    /already sent for a different order or amount/,
  );
});


test('the ledger shows what each order has refunded and has in progress', async (t) => {
  const { adminId, db, service } = await setup();
  let status = 'SUCCESS';
  stubCashfree(t, (call) => cfRefund(call, status));
  await service.refund(
    'BB-0001',
    { amountPaise: 56000, reason: 'One bag short', refundId: newRefundId() },
    adminId,
  );
  status = 'PENDING';
  await service.refund(
    'BB-0001',
    { amountPaise: 1000, reason: 'Delivery late', refundId: newRefundId() },
    adminId,
  );

  const ledger = await new AdminRepository(db as never).getLedger(new Date(0));

  assert.equal(ledger.refundedPaise, 56000);
  assert.equal(ledger.recentOrders[0]!.refundedPaise, 56000);
  assert.equal(ledger.recentOrders[0]!.refundingPaise, 1000);
});
