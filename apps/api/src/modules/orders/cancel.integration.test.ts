import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';

/**
 * Cancelling an unpaid order, by the buyer or by the daily expiry, against
 * real Postgres. Cashfree is stubbed: the point is what we do with each of
 * its answers, and that money arriving afterwards is never lost quietly.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

process.env.CASHFREE_CLIENT_ID = 'TEST-cancel';
process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';

const TOTAL_RUPEES = 2560;

interface Seed {
  code: string;
  daysAgo?: number;
  gateway?: string;
  payment?: 'unpaid' | 'pending' | 'paid';
  user?: 'buyer' | 'other';
}

async function setup(seeds: Seed[]) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const buyer = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const other = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  for (const seed of seeds) {
    const payment = seed.payment ?? 'unpaid';
    const isPaid = payment === 'paid';
    await pg.exec(`insert into orders.orders (user_id, order_code, delivery_name, delivery_phone,
        delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
        total_paise, payment_status, status, gateway_order_id, gateway_payment_id, paid_at, placed_at)
      values ('${seed.user === 'other' ? other : buyer}', '${seed.code}', 'Asha', '9800000001',
        '580020', 'Dharwad', 'morning', 200000, 56000, 0, 256000, '${payment}',
        '${isPaid ? 'confirmed' : 'placed'}', ${seed.gateway ? `'${seed.gateway}'` : 'null'},
        ${isPaid ? `'pay_${seed.code}'` : 'null'}, ${isPaid ? 'now()' : 'null'},
        now() - interval '${seed.daysAgo ?? 0} days')`);
  }

  const logged: Array<{ fields: Record<string, unknown>; message: string }> = [];
  const logger = {
    error: (fields: Record<string, unknown>, message: string) => logged.push({ fields, message }),
  };
  const repository = new OrdersRepository(db as never);
  const service = new OrdersService(repository, undefined, undefined, logger as never);
  const state = async (code: string) =>
    (
      await pg.query<{ status: string; payment_status: string }>(
        `select status, payment_status from orders.orders where order_code = '${code}'`,
      )
    ).rows[0]!;
  return { buyer, logged, other, pg, repository, service, state };
}

interface Call {
  body: unknown;
  method: string;
  url: string;
}

/** Cashfree for one test: `answer` gives a body, or `{ status, body }` for an error. */
function stubCashfree(t: test.TestContext, answer: (call: Call) => unknown): Call[] {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = {
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      method: init?.method ?? 'GET',
      url: String(input),
    };
    calls.push(call);
    const result = await answer(call);
    if (result instanceof Response) return result;
    return new Response(JSON.stringify(result), { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

const order = (id: string, status: string) => ({ order_id: id, order_status: status });
const success = [
  { cf_payment_id: 'pay_late', payment_amount: TOTAL_RUPEES, payment_status: 'SUCCESS' },
];
const isTerminate = (call: Call) => call.method === 'PATCH';
const isPayments = (call: Call) => call.url.endsWith('/payments');

/** Cashfree terminates on request and holds no payments. */
const terminates = (call: Call) =>
  isPayments(call) ? [] : order(call.url.split('/').pop()!, 'TERMINATED');

test('a buyer cancels their own unpaid order, and cancelling again changes nothing', async (t) => {
  const { buyer, service, state } = await setup([{ code: 'BB-0001' }]);
  const calls = stubCashfree(t, () => assert.fail('no Cashfree order to ask about'));

  const cancelled = await service.cancel('BB-0001', buyer);

  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(await state('BB-0001'), { status: 'cancelled', payment_status: 'unpaid' });
  assert.equal((await service.cancel('BB-0001', buyer)).status, 'cancelled');
  assert.equal(calls.length, 0);
});

test("someone else's order is not found, and a paid one cannot be cancelled", async () => {
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', user: 'other' },
    { code: 'BB-0002', payment: 'paid', gateway: 'cf_P' },
  ]);

  await assert.rejects(service.cancel('BB-0001', buyer), { code: 'ORDER_NOT_FOUND' });
  await assert.rejects(service.cancel('BB-0002', buyer), { code: 'ORDER_NOT_CANCELLABLE' });
  assert.equal((await state('BB-0001')).status, 'placed');
  assert.equal((await state('BB-0002')).status, 'confirmed');
});

test('an order with a payment window open is ended at Cashfree before it is cancelled', async (t) => {
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  const calls = stubCashfree(t, terminates);

  await service.cancel('BB-0001', buyer);

  const terminate = calls.find(isTerminate);
  assert.ok(terminate?.url.endsWith('/orders/cf_A'));
  assert.deepEqual(terminate?.body, { order_status: 'TERMINATED' });
  // Out of `pending`, so the reconciler stops asking about it.
  assert.deepEqual(await state('BB-0001'), { status: 'cancelled', payment_status: 'unpaid' });
});

test('a payment Cashfree is still working on stops the cancel', async (t) => {
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  stubCashfree(t, (call) => (isPayments(call) ? [] : order('cf_A', 'TERMINATION_REQUESTED')));

  await assert.rejects(service.cancel('BB-0001', buyer), { code: 'PAYMENT_PENDING' });
  assert.deepEqual(await state('BB-0001'), { status: 'placed', payment_status: 'pending' });
});

test('an order Cashfree says is paid is recorded as paid, not cancelled', async (t) => {
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  // Cashfree refuses to terminate a paid order; we ask what it is instead.
  stubCashfree(t, (call) => {
    if (isTerminate(call)) return new Response('{"message":"order is paid"}', { status: 400 });
    return isPayments(call) ? success : order('cf_A', 'PAID');
  });

  await assert.rejects(service.cancel('BB-0001', buyer), { code: 'ALREADY_PAID' });
  assert.deepEqual(await state('BB-0001'), { status: 'confirmed', payment_status: 'paid' });
});

test('the same payment reported twice for a paid order logs nothing', async () => {
  const { logged, service } = await setup([{ code: 'BB-0001', payment: 'paid', gateway: 'cf_P' }]);

  const recorded = await service.recordWebhookPayment('cf_P', {
    amountPaise: 256000,
    paymentId: 'pay_BB-0001',
  });

  assert.equal(recorded, false);
  assert.deepEqual(logged, []);
});

test('a cancelled order is neither paid nor reopened, even mid-race', async () => {
  // Cancelled while its payment was still marked pending: what a cancel
  // racing a payment could leave for a moment.
  const { buyer, pg, repository, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  await pg.exec(`update orders.orders set status = 'cancelled' where order_code = 'BB-0001'`);
  const [row] = (
    await pg.query<{ id: string }>(`select id from orders.orders where order_code = 'BB-0001'`)
  ).rows;

  const paid = await service.recordWebhookPayment('cf_A', {
    amountPaise: 256000,
    paymentId: 'pay_late',
  });
  const reopened = await repository.attachGatewayOrder(row!.id, buyer, 'cf_B', 'cf_A');

  assert.equal(paid, false);
  assert.equal(reopened, null);
  assert.deepEqual(await state('BB-0001'), { status: 'cancelled', payment_status: 'pending' });
});

test('a payment that landed just as the order terminated is recorded, not cancelled', async (t) => {
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  stubCashfree(t, (call) => (isPayments(call) ? success : order('cf_A', 'TERMINATED')));

  await assert.rejects(service.cancel('BB-0001', buyer), { code: 'ALREADY_PAID' });
  assert.equal((await state('BB-0001')).payment_status, 'paid');
});

test('a cancelled order cannot be paid, and money that arrives anyway is logged for a refund', async (t) => {
  const { buyer, logged, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  stubCashfree(t, terminates);
  await service.cancel('BB-0001', buyer);

  await assert.rejects(service.startPayment('BB-0001', buyer, true), { code: 'ORDER_CANCELLED' });
  const recorded = await service.recordWebhookPayment('cf_A', {
    amountPaise: 256000,
    paymentId: 'pay_late',
  });

  assert.equal(recorded, false);
  assert.deepEqual(await state('BB-0001'), { status: 'cancelled', payment_status: 'unpaid' });
  assert.equal(logged.length, 1);
  assert.equal(logged[0]!.fields.orderCode, 'BB-0001');
  assert.equal(logged[0]!.fields.gatewayPaymentId, 'pay_late');
});

test('the daily expiry cancels stale unpaid orders and leaves paid, newer and busy ones', async (t) => {
  const { service, state } = await setup([
    { code: 'BB-OLD', daysAgo: 4 },
    { code: 'BB-NEW', daysAgo: 1 },
    { code: 'BB-PAID', daysAgo: 4, payment: 'paid', gateway: 'cf_P' },
    { code: 'BB-OPEN', daysAgo: 4, payment: 'pending', gateway: 'cf_OPEN' },
    { code: 'BB-ENDED', daysAgo: 4, payment: 'pending', gateway: 'cf_ENDED' },
  ]);
  stubCashfree(t, (call) => {
    if (isPayments(call)) return [];
    return call.url.includes('cf_OPEN')
      ? order('cf_OPEN', 'TERMINATION_REQUESTED')
      : terminates(call);
  });

  const result = await service.expireUnpaidOrders();

  assert.deepEqual(result, { checked: 3, cancelled: 2, failures: [] });
  assert.equal((await state('BB-OLD')).status, 'cancelled');
  assert.equal((await state('BB-ENDED')).status, 'cancelled');
  assert.equal((await state('BB-NEW')).status, 'placed');
  assert.equal((await state('BB-PAID')).status, 'confirmed');
  assert.deepEqual(await state('BB-OPEN'), { status: 'placed', payment_status: 'pending' });
});

test('one order Cashfree fails on does not stop the expiry cancelling the rest', async (t) => {
  const { service, state } = await setup([
    { code: 'BB-0001', daysAgo: 5, payment: 'pending', gateway: 'cf_DOWN' },
    { code: 'BB-0002', daysAgo: 4 },
  ]);
  stubCashfree(t, (call) =>
    call.url.includes('cf_DOWN') ? new Response('down', { status: 503 }) : terminates(call),
  );

  const result = await service.expireUnpaidOrders();

  assert.equal(result.cancelled, 1);
  assert.deepEqual(
    result.failures.map((failure) => failure.id),
    ['BB-0001'],
  );
  assert.equal((await state('BB-0001')).status, 'placed');
  assert.equal((await state('BB-0002')).status, 'cancelled');
});

test('a payment still in progress on an expired Cashfree order stops the cancel', async (t) => {
  // A UPI request sent just before the window closed can still be approved.
  const { buyer, service, state } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  stubCashfree(t, (call) => {
    if (isTerminate(call)) return new Response('{"message":"order expired"}', { status: 400 });
    if (isPayments(call)) {
      return [
        { cf_payment_id: 'pay_upi', payment_amount: TOTAL_RUPEES, payment_status: 'PENDING' },
      ];
    }
    return order('cf_A', 'EXPIRED');
  });

  await assert.rejects(service.cancel('BB-0001', buyer), { code: 'PAYMENT_PENDING' });
  assert.deepEqual(await state('BB-0001'), { status: 'placed', payment_status: 'pending' });
});

test('a cancel that loses a race to another cancel answers with the cancelled order', async (t) => {
  const { buyer, pg, service } = await setup([
    { code: 'BB-0001', payment: 'pending', gateway: 'cf_A' },
  ]);
  // The other cancel lands while this one is talking to Cashfree.
  stubCashfree(t, async (call) => {
    if (isTerminate(call)) {
      await pg.exec(`update orders.orders set status = 'cancelled', payment_status = 'unpaid'
        where order_code = 'BB-0001'`);
    }
    return terminates(call);
  });

  assert.equal((await service.cancel('BB-0001', buyer)).status, 'cancelled');
});
