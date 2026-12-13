import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';
import { RefundsRepository } from './refunds.repository.js';
import { RefundsService } from './refunds.service.js';
import { UnappliedPaymentsRepository } from './unapplied-payments.repository.js';
import { UnappliedPaymentsService } from './unapplied-payments.service.js';

/**
 * Money Cashfree took that no order could take, against the real migrations:
 * it is held once however often it is reported, the buyer is told once, the
 * order and the seller's ledger are left alone, and staff can give it back
 * through the Cashfree order it was actually paid on.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

process.env.CASHFREE_CLIENT_ID = 'TEST-unapplied';
process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';

/** ₹2,560. */
const TOTAL_PAISE = 256_000;
const TOTAL_RUPEES = 2560;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Seed {
  status?: 'placed' | 'confirmed' | 'cancelled';
  payment?: 'unpaid' | 'pending' | 'paid';
  gateway?: string;
  paymentId?: string;
  updatedDaysAgo?: number;
}

async function setup(seed: Seed = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    ((await pg.query<{ id: string }>(sql, params)).rows[0] as { id: string }).id;
  const buyer = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const admin = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  const sellerUser = await one(
    `insert into identity.users (phone) values ('+919800000003') returning id`,
  );
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-1') returning id`,
    [sellerUser],
  );
  const seller = await one(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Dharwad Traders') returning id`,
    [sellerUser, application],
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  const payment = seed.payment ?? 'unpaid';
  const isPaid = payment === 'paid';
  const order = await one(
    `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
        delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
        total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at, updated_at)
      values ($1, $2, 'BB-0001', $3, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
        200000, 56000, 0, ${TOTAL_PAISE}, $4, $5, $6, $7, now() - make_interval(days => $8))
      returning id`,
    [
      buyer,
      seller,
      seed.status ?? 'cancelled',
      payment,
      seed.gateway === undefined ? 'BB-0001-a1b2c3' : seed.gateway,
      isPaid ? (seed.paymentId ?? 'pay_original') : null,
      isPaid ? new Date() : null,
      seed.updatedDaysAgo ?? 0,
    ],
  );

  const logged: Array<{ fields: Record<string, unknown>; message: string }> = [];
  const logger = {
    error: (fields: Record<string, unknown>, message: string) => logged.push({ fields, message }),
  };
  const notifications = new NotificationsService(new NotificationsRepository());
  const unapplied = new UnappliedPaymentsService(
    new UnappliedPaymentsRepository(db as never),
    notifications,
    logger as never,
  );
  const orders = new OrdersService(
    new OrdersRepository(db as never),
    undefined,
    notifications,
    logger as never,
    unapplied,
  );
  const refunds = new RefundsService(new RefundsRepository(db as never), notifications, unapplied);
  return { admin, buyer, logged, order, orders, pg, refunds, sellerUser, unapplied };
}

const held = async (pg: PGlite) =>
  (
    await pg.query<{
      id: string;
      order_id: string | null;
      gateway_order_id: string;
      amount_paise: string | number;
      reason: string;
      status: string;
      refund_id: string | null;
      refund_failure: string | null;
    }>('select * from orders.unapplied_payments order by created_at')
  ).rows;

const inbox = async (pg: PGlite) =>
  (
    await pg.query<{ user_id: string; kind: string; title: string; body: string }>(
      'select user_id, kind, title, body from notifications.notifications order by created_at, kind',
    )
  ).rows;

const orderState = async (pg: PGlite) =>
  (
    await pg.query<{ status: string; payment_status: string; gateway_payment_id: string | null }>(
      `select status, payment_status, gateway_payment_id from orders.orders where order_code = 'BB-0001'`,
    )
  ).rows[0]!;

const ledgerRows = async (pg: PGlite) =>
  Number(
    (await pg.query<{ n: number }>('select count(*)::int as n from payouts.ledger_entries'))
      .rows[0]!.n,
  );

interface Call {
  body: { refund_id?: string; refund_amount?: number } | undefined;
  method: string;
  url: string;
}

/** Cashfree for one test. */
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

const paidList = (paymentId = 'pay_late', amount = TOTAL_RUPEES) => ({
  body: [{ cf_payment_id: paymentId, payment_amount: amount, payment_status: 'SUCCESS' }],
});
const refundAnswer = (call: Call, status: string) => ({
  body: {
    cf_refund_id: 778,
    refund_id: call.body?.refund_id ?? call.url.split('/').pop(),
    refund_status: status,
    status_description: status === 'CANCELLED' ? 'Bank refused it' : 'ok',
  },
});
const late = { amountPaise: TOTAL_PAISE, paymentId: 'pay_late' };

test('a payment for a cancelled order is held once, however often it is reported', async (t) => {
  const { buyer, logged, order, orders, pg } = await setup();
  stubCashfree(t, () => paidList());

  assert.equal(await orders.recordWebhookPayment('BB-0001-a1b2c3', late), false);
  assert.equal(await orders.recordWebhookPayment('BB-0001-a1b2c3', late), false);
  await assert.rejects(
    orders.confirmPayment({ orderCode: 'BB-0001' }, buyer),
    (error: { code?: string; message?: string }) => {
      assert.equal(error.code, 'PAYMENT_UNAPPLIED');
      assert.match(error.message ?? '', /after the order was cancelled\. We'll refund it/);
      return true;
    },
  );

  const rows = await held(pg);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.order_id, order);
  assert.equal(rows[0]?.gateway_order_id, 'BB-0001-a1b2c3');
  assert.equal(Number(rows[0]?.amount_paise), TOTAL_PAISE);
  assert.equal(rows[0]?.reason, 'order_cancelled');
  assert.equal(rows[0]?.status, 'open');
  assert.equal(logged.length, 1, 'logged once, when first held');

  const told = await inbox(pg);
  assert.deepEqual(
    told.map((row) => [row.user_id, row.kind]),
    [[buyer, 'payment_unapplied']],
  );
  assert.match(told[0]!.body, /after it was cancelled/);
});

test('holding a payment changes nothing on the order and nothing for the seller', async () => {
  const { orders, pg } = await setup();

  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);

  assert.deepEqual(await orderState(pg), {
    status: 'cancelled',
    payment_status: 'unpaid',
    gateway_payment_id: null,
  });
  assert.equal(await ledgerRows(pg), 0);
});

test('the order’s own payment reported again is not held', async () => {
  const { orders, pg } = await setup({
    status: 'confirmed',
    payment: 'paid',
    paymentId: 'pay_late',
  });

  assert.equal(await orders.recordWebhookPayment('BB-0001-a1b2c3', late), false);

  assert.equal((await held(pg)).length, 0);
  assert.equal((await inbox(pg)).length, 0);
});

test('a payment on an earlier attempt is found by its order code', async () => {
  const { order, orders, pg } = await setup({
    status: 'placed',
    payment: 'pending',
    gateway: 'BB-0001-ffffff',
  });

  await orders.recordWebhookPayment('BB-0001-0a0b0c', late);

  const [row] = await held(pg);
  assert.equal(row?.reason, 'earlier_attempt');
  assert.equal(row?.order_id, order);
  assert.equal(
    row?.gateway_order_id,
    'BB-0001-0a0b0c',
    'kept, so the refund goes back the way it came',
  );
  assert.equal((await orderState(pg)).payment_status, 'pending', 'the live attempt is untouched');
});

test('a payment for a different amount is held as a mismatch', async () => {
  const { orders, pg } = await setup({ status: 'placed', payment: 'pending' });

  await orders.recordWebhookPayment('BB-0001-a1b2c3', {
    amountPaise: 100_000,
    paymentId: 'pay_short',
  });

  const [row] = await held(pg);
  assert.equal(row?.reason, 'amount_mismatch');
  assert.equal(Number(row?.amount_paise), 100_000, 'what was taken, which is what goes back');
});

test('a second payment on a paid order is held, and only the buyer is told', async () => {
  const { buyer, orders, pg } = await setup({
    status: 'confirmed',
    payment: 'paid',
    paymentId: 'pay_first',
  });

  await orders.recordWebhookPayment('BB-0001-a1b2c3', {
    amountPaise: TOTAL_PAISE,
    paymentId: 'pay_second',
  });

  assert.equal((await held(pg))[0]?.reason, 'second_payment');
  assert.deepEqual(
    (await inbox(pg)).map((row) => row.user_id),
    [buyer],
  );
  assert.equal((await orderState(pg)).gateway_payment_id, 'pay_first');
});

test('a payment naming no order of ours is logged, not held for a refund', async () => {
  // The webhook is registered for the whole Cashfree account: a payment link
  // made in the dashboard reaches it too, and is not ours to give back.
  const { logged, orders, pg } = await setup();

  await orders.recordWebhookPayment('ZZ-9999-a1b2c3', {
    amountPaise: 5_000,
    paymentId: 'pay_stray',
  });
  await orders.recordWebhookPayment('cf_link_without_attempt', {
    amountPaise: 5_000,
    paymentId: 'pay_link',
  });

  assert.equal((await held(pg)).length, 0);
  assert.equal((await inbox(pg)).length, 0);
  assert.equal(logged.length, 2);
});

test('confirm on a paid order answers with the order, even when a second payment is held', async (t) => {
  const { buyer, orders, pg } = await setup({ status: 'placed', payment: 'pending' });
  const original = globalThis.fetch;
  // While confirm asks Cashfree, the webhook records the first payment; Cashfree
  // then lists a second one first.
  globalThis.fetch = (async () => {
    await pg.query(
      `update orders.orders set payment_status = 'paid', status = 'confirmed', gateway_payment_id = 'pay_first', paid_at = now()`,
    );
    return new Response(JSON.stringify(paidList('pay_second').body), { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });

  const order = await orders.confirmPayment({ orderCode: 'BB-0001' }, buyer);

  assert.equal(order.paymentStatus, 'paid');
  assert.equal(
    (await held(pg))[0]?.reason,
    'second_payment',
    'still held, and the buyer told separately',
  );
});

test('the sweep skips cancelled orders already refunded, and ones whose payment is already held', async (t) => {
  const { orders, pg } = await setup({ updatedDaysAgo: 1 });
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  const calls = stubCashfree(t, () => paidList());

  await orders.reconcilePendingPayments();
  await pg.query(`delete from orders.unapplied_payments`);
  await pg.query(
    `update orders.orders set payment_status = 'refunded', gateway_payment_id = 'pay_x', paid_at = now()`,
  );
  await orders.reconcilePendingPayments();

  assert.equal(calls.length, 0);
});

test('the reconciler finds a recently cancelled order’s payment whose webhook never came', async (t) => {
  const { orders, pg } = await setup({ updatedDaysAgo: 1 });
  const calls = stubCashfree(t, () => paidList());

  await orders.reconcilePendingPayments();

  assert.equal((await held(pg))[0]?.reason, 'order_cancelled');
  assert.ok(calls.some((call) => call.url.endsWith('/orders/BB-0001-a1b2c3/payments')));
});

test('the reconciler leaves orders cancelled more than 3 days ago alone', async (t) => {
  const { orders, pg } = await setup({ updatedDaysAgo: 4 });
  const calls = stubCashfree(t, () => paidList());

  await orders.reconcilePendingPayments();

  assert.equal(calls.length, 0);
  assert.equal((await held(pg)).length, 0);
});

test('staff refund goes to the Cashfree order the money was paid on, and the buyer is told', async (t) => {
  const { admin, buyer, orders, pg, unapplied } = await setup({
    status: 'placed',
    payment: 'pending',
    gateway: 'BB-0001-ffffff',
  });
  await orders.recordWebhookPayment('BB-0001-0a0b0c', late);
  const calls = stubCashfree(t, (call) => refundAnswer(call, 'SUCCESS'));
  const [row] = await held(pg);

  const result = await unapplied.refund(row!.id, admin);

  assert.equal(result.status, 'refunded');
  assert.equal(calls.length, 1);
  assert.match(calls[0]!.url, /\/orders\/BB-0001-0a0b0c\/refunds$/);
  assert.equal(calls[0]!.body?.refund_amount, TOTAL_RUPEES);
  const told = (await inbox(pg)).filter((note) => note.kind === 'order_refunded');
  assert.deepEqual(
    told.map((note) => [note.user_id, note.title]),
    [[buyer, 'Refund issued']],
  );
  assert.match(told[0]!.body, /₹2,560 refunded/);
  assert.equal(await ledgerRows(pg), 0, 'no seller share to take back');
});

test('a refund in flight cannot be sent twice; the webhook settles it once', async (t) => {
  const { admin, orders, pg, refunds, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  const calls = stubCashfree(t, (call) => refundAnswer(call, 'PENDING'));
  const [row] = await held(pg);

  assert.equal((await unapplied.refund(row!.id, admin)).status, 'refunding');
  await assert.rejects(
    unapplied.refund(row!.id, admin),
    (error: { code?: string }) => error.code === 'NOT_REFUNDABLE',
  );
  assert.equal(calls.length, 1);

  const refundId = (await held(pg))[0]!.refund_id!;
  const settled = { cfRefundId: '778', description: 'ok', refundId, state: 'succeeded' as const };
  await refunds.recordWebhookRefund(settled);
  await refunds.recordWebhookRefund(settled);

  assert.equal((await held(pg))[0]?.status, 'refunded');
  assert.equal((await inbox(pg)).filter((note) => note.kind === 'order_refunded').length, 1);
});

test('a refund Cashfree refuses leaves it open with the reason, and the next try is a new refund', async (t) => {
  const { admin, orders, pg, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  let refuse = true;
  const calls = stubCashfree(t, (call) =>
    refuse
      ? { body: { message: 'Refund not allowed' }, status: 400 }
      : refundAnswer(call, 'SUCCESS'),
  );
  const [row] = await held(pg);

  const refused = await unapplied.refund(row!.id, admin);
  assert.equal(refused.status, 'open');
  assert.match(refused.refundFailure ?? '', /Refund not allowed/);

  refuse = false;
  assert.equal((await unapplied.refund(row!.id, admin)).status, 'refunded');
  assert.notEqual(calls[0]!.body?.refund_id, calls[1]!.body?.refund_id);
});

test('the refund reconciler settles one Cashfree has finished', async (t) => {
  const { admin, orders, pg, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  stubCashfree(t, (call) => refundAnswer(call, 'PENDING'));
  await unapplied.refund((await held(pg))[0]!.id, admin);
  stubCashfree(t, (call) => refundAnswer(call, 'SUCCESS'));

  const result = await unapplied.reconcileRefunds(new Date(Date.now() + DAY_MS));

  assert.equal(result.settled, 1);
  assert.equal((await held(pg))[0]?.status, 'refunded');
});

test('resolving needs a note, takes it off the list, and refuses one being refunded', async (t) => {
  const { admin, orders, pg, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  await orders.recordWebhookPayment('BB-0001-a1b2c3', {
    amountPaise: 5_000,
    paymentId: 'pay_other',
  });
  const [first, second] = await held(pg);

  await assert.rejects(
    unapplied.resolve(first!.id, { note: '' }, admin),
    (error: { code?: string }) => error.code === 'INVALID_RESOLUTION',
  );
  const resolved = await unapplied.resolve(
    first!.id,
    { note: 'Refunded in the Cashfree dashboard' },
    admin,
  );
  assert.equal(resolved.status, 'resolved');
  assert.deepEqual(
    (await unapplied.list()).map((item) => item.id),
    [second!.id],
  );

  stubCashfree(t, (call) => refundAnswer(call, 'PENDING'));
  await unapplied.refund(second!.id, admin);
  await assert.rejects(
    unapplied.resolve(second!.id, { note: 'Trying to close it' }, admin),
    (error: { code?: string }) => error.code === 'NOT_OPEN',
  );
});

test('the list carries the order code, amount and reason, oldest first', async () => {
  const { orders, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);

  const [item] = await unapplied.list();
  assert.equal(item?.orderCode, 'BB-0001');
  assert.equal(item?.amountPaise, TOTAL_PAISE);
  assert.equal(item?.reason, 'order_cancelled');
  assert.equal(item?.status, 'open');
  assert.equal(item?.refundAttempts, 0);
});

test('a refund Cashfree reports as failed tells nobody, and it can be tried again', async (t) => {
  const { admin, orders, pg, refunds, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  stubCashfree(t, (call) => refundAnswer(call, 'PENDING'));
  await unapplied.refund((await held(pg))[0]!.id, admin);
  const refundId = (await held(pg))[0]!.refund_id!;

  await refunds.recordWebhookRefund({
    cfRefundId: '778',
    description: 'Bank refused it',
    refundId,
    state: 'failed',
  });

  const [row] = await held(pg);
  assert.equal(row?.status, 'open');
  assert.equal(row?.refund_failure, 'Bank refused it');
  assert.equal((await inbox(pg)).filter((note) => note.kind === 'order_refunded').length, 0);
});

test('a late report cannot undo a refund already made', async (t) => {
  const { admin, orders, pg, refunds, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  stubCashfree(t, (call) => refundAnswer(call, 'SUCCESS'));
  await unapplied.refund((await held(pg))[0]!.id, admin);
  const refundId = (await held(pg))[0]!.refund_id!;

  await refunds.recordWebhookRefund({
    cfRefundId: '778',
    description: 'late',
    refundId,
    state: 'failed',
  });

  assert.equal((await held(pg))[0]?.status, 'refunded');
});

test('sending a refund again clears the last refusal', async (t) => {
  const { admin, orders, pg, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', late);
  let refuse = true;
  stubCashfree(t, (call) =>
    refuse
      ? { body: { message: 'Refund not allowed' }, status: 400 }
      : refundAnswer(call, 'PENDING'),
  );
  const id = (await held(pg))[0]!.id;
  await unapplied.refund(id, admin);
  refuse = false;

  const retried = await unapplied.refund(id, admin);

  assert.equal(retried.status, 'refunding');
  assert.equal(retried.refundFailure, null);
});

test('a payment held on an earlier attempt does not hide the newer attempt from the sweep', async (t) => {
  const { orders, pg } = await setup({ updatedDaysAgo: 1, gateway: 'BB-0001-ffffff' });
  await orders.recordWebhookPayment('BB-0001-0a0b0c', {
    amountPaise: TOTAL_PAISE,
    paymentId: 'pay_old',
  });
  const calls = stubCashfree(t, () => paidList('pay_new'));

  await orders.reconcilePendingPayments();

  assert.ok(calls.some((call) => call.url.endsWith('/orders/BB-0001-ffffff/payments')));
  assert.deepEqual((await held(pg)).map((row) => row.gateway_order_id).sort(), [
    'BB-0001-0a0b0c',
    'BB-0001-ffffff',
  ]);
});

test('refunds Cashfree has not settled yet do not keep newer ones from being checked', async (t) => {
  const { admin, orders, pg, unapplied } = await setup();
  await orders.recordWebhookPayment('BB-0001-a1b2c3', {
    amountPaise: TOTAL_PAISE,
    paymentId: 'pay_a',
  });
  await orders.recordWebhookPayment('BB-0001-a1b2c3', { amountPaise: 5_000, paymentId: 'pay_b' });
  stubCashfree(t, (call) => refundAnswer(call, 'PENDING'));
  const [first, second] = await held(pg);
  await unapplied.refund(first!.id, admin);
  await unapplied.refund(second!.id, admin);
  // The first refund is still with the bank; the second is done.
  const firstRefund = (await held(pg)).find((row) => row.id === first!.id)!.refund_id!;
  stubCashfree(t, (call) =>
    refundAnswer(call, call.url.endsWith(firstRefund) ? 'PENDING' : 'SUCCESS'),
  );
  const later = new Date(Date.now() + DAY_MS);

  await unapplied.reconcileRefunds(later, 1);
  await unapplied.reconcileRefunds(new Date(later.getTime() + DAY_MS), 1);

  assert.equal((await held(pg)).find((row) => row.id === second!.id)?.status, 'refunded');
});
