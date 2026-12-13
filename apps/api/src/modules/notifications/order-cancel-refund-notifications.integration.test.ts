import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { OrdersRepository } from '../orders/orders.repository.js';
import { OrdersService } from '../orders/orders.service.js';
import { RefundsRepository } from '../orders/refunds.repository.js';
import { RefundsService } from '../orders/refunds.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';

/**
 * Cancellations and refunds tell the people they affect, against the real
 * migrations: the new kinds pass the database's CHECK, each is written once
 * however many times the same event is reported, and nothing is written for
 * a change that rolled back.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

process.env.CASHFREE_CLIENT_ID = 'TEST-refund-notifications';
process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';

/** ₹2,560, paid through Cashfree order `cf_A`. */
const TOTAL_PAISE = 256_000;

let refundIds = 0;
const newRefundId = () => `rfnote${String((refundIds += 1)).padStart(6, '0')}`;

interface Seed {
  /** Platform stock has no seller. */
  hasSeller?: boolean;
  status?: 'confirmed' | 'dispatched' | 'delivered';
}

async function setup({ hasSeller = true, status = 'confirmed' }: Seed = {}) {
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
  const order = await one(
    `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
        delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
        total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at)
      values ($1, $2, 'BB-0001', $3, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
        200000, 56000, 0, ${TOTAL_PAISE}, 'paid', 'cf_A', 'pay_1', now())
      returning id`,
    [buyer, hasSeller ? seller : null, status],
  );
  if (hasSeller) {
    await pg.query(
      `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
       values ($1, 'sale', 230400, ${TOTAL_PAISE}, 25600, $2, 'Order BB-0001')`,
      [seller, order],
    );
  }

  const notifications = new NotificationsService(new NotificationsRepository());
  const refundsRepository = new RefundsRepository(db as never);
  const refunds = new RefundsService(refundsRepository, notifications);
  return { admin, buyer, db, notifications, pg, refunds, refundsRepository, sellerUser };
}

const inbox = async (pg: PGlite) =>
  (
    await pg.query<{
      user_id: string;
      kind: string;
      title: string;
      body: string;
      dedupe_key: string;
    }>(
      'select user_id, kind, title, body, dedupe_key from notifications.notifications order by created_at, kind',
    )
  ).rows;

const orderState = async (pg: PGlite) =>
  (
    await pg.query<{ status: string; payment_status: string }>(
      `select status, payment_status from orders.orders where order_code = 'BB-0001'`,
    )
  ).rows[0]!;

/** Cashfree for one test: every refund answers with `status`. */
function stubCashfree(t: test.TestContext, status: string) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as { refund_id?: string }) : undefined;
    return new Response(
      JSON.stringify({
        cf_refund_id: 778,
        refund_id: body?.refund_id ?? String(input).split('/').pop(),
        refund_status: status,
        status_description: status === 'CANCELLED' ? 'Bank refused it' : 'ok',
      }),
      { status: 200 },
    );
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
}

const refund = (amountPaise: number) => ({
  amountPaise,
  reason: 'Cement arrived damaged',
  refundId: newRefundId(),
});

test('a partial refund tells the buyer and the seller that amount, and cancels nothing', async (t) => {
  const { admin, buyer, pg, refunds, sellerUser } = await setup();
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(100_000), admin);

  const rows = await inbox(pg);
  assert.deepEqual(
    rows.map((row) => [row.user_id, row.kind, row.title]),
    [
      [buyer, 'order_refunded', 'Refund issued'],
      [sellerUser, 'order_refunded_seller', 'Refund on #BB-0001'],
    ],
  );
  assert.match(rows[0]!.body, /₹1,000 refunded/);
  assert.deepEqual(await orderState(pg), { status: 'confirmed', payment_status: 'paid' });
});

test('the refund that completes the total says the order is cancelled', async (t) => {
  const { admin, pg, refunds } = await setup();
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(100_000), admin);
  await refunds.refund('BB-0001', refund(TOTAL_PAISE - 100_000), admin);

  const titles = (await inbox(pg)).map((row) => row.title);
  assert.deepEqual(titles, [
    'Refund issued',
    'Refund on #BB-0001',
    'Order cancelled and refunded',
    'Order cancelled',
  ]);
  assert.deepEqual(await orderState(pg), { status: 'cancelled', payment_status: 'refunded' });
});

test('a full refund of a dispatched order cancels it, and the seller hears it is coming back', async (t) => {
  const { admin, pg, refunds, sellerUser } = await setup({ status: 'dispatched' });
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);

  const toSeller = (await inbox(pg)).find((row) => row.user_id === sellerUser);
  assert.equal(toSeller?.title, 'Order cancelled');
  assert.match(toSeller?.body ?? '', /already with the driver/);
});

test('a full refund of a delivered order is a refund, not a cancellation', async (t) => {
  const { admin, pg, refunds } = await setup({ status: 'delivered' });
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);

  assert.deepEqual(
    (await inbox(pg)).map((row) => row.title),
    ['Refund issued', 'Refund on #BB-0001'],
  );
  assert.deepEqual(await orderState(pg), { status: 'delivered', payment_status: 'refunded' });
});

test('the same refund reported again, by webhook or reconciler, tells nobody twice', async (t) => {
  const { admin, pg, refunds } = await setup();
  stubCashfree(t, 'PENDING');
  const opened = await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);
  assert.equal((await inbox(pg)).length, 0, 'pending is not refunded yet');

  const report = {
    cfRefundId: '778',
    description: 'ok',
    refundId: opened.refundId,
    state: 'succeeded' as const,
  };
  await refunds.recordWebhookRefund(report);
  await refunds.recordWebhookRefund(report);
  stubCashfree(t, 'SUCCESS');
  await refunds.reconcilePendingRefunds(new Date(Date.now() + 60 * 60 * 1000));

  assert.equal((await inbox(pg)).length, 2, 'one to the buyer, one to the seller');
});

test('a refund Cashfree refuses tells nobody', async (t) => {
  const { admin, pg, refunds } = await setup();
  stubCashfree(t, 'CANCELLED');

  const failed = await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);

  assert.equal(failed.status, 'failed');
  assert.equal((await inbox(pg)).length, 0);
});

test('platform stock refunds tell only the buyer', async (t) => {
  const { admin, buyer, pg, refunds } = await setup({ hasSeller: false });
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);

  assert.deepEqual(
    (await inbox(pg)).map((row) => [row.user_id, row.title]),
    [[buyer, 'Order cancelled and refunded']],
  );
});

test('if the notification step fails, the refund is not settled either', async (t) => {
  const { admin, pg, refundsRepository } = await setup();
  stubCashfree(t, 'PENDING');
  const opened = await new RefundsService(refundsRepository).refund(
    'BB-0001',
    refund(TOTAL_PAISE),
    admin,
  );

  await assert.rejects(
    refundsRepository.settle(
      opened.refundId,
      { cfRefundId: '778', failureReason: null, status: 'succeeded' },
      async () => {
        throw new Error('notification step failed');
      },
    ),
  );

  const [row] = (await pg.query<{ status: string }>('select status from orders.refunds')).rows;
  assert.equal(row?.status, 'pending', 'left for the webhook or reconciler to settle again');
  assert.deepEqual(await orderState(pg), { status: 'confirmed', payment_status: 'paid' });
  assert.equal((await inbox(pg)).length, 0);
});

/** An unpaid order placed `daysAgo` days ago, with no Cashfree order to end. */
async function unpaid(pg: PGlite, buyer: string, code: string, daysAgo: number) {
  await pg.query(
    `insert into orders.orders (user_id, order_code, delivery_name, delivery_phone, delivery_pincode,
        delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise, total_paise, placed_at)
      values ($1, $2, 'Asha', '9800000001', '580020', 'Dharwad', 'morning', 200000, 56000, 0, ${TOTAL_PAISE},
        now() - make_interval(days => $3))`,
    [buyer, code, daysAgo],
  );
}

test('an unpaid order that expires tells the buyer once, however often the expiry runs', async () => {
  const { buyer, db, notifications, pg } = await setup();
  await unpaid(pg, buyer, 'BB-OLD', 4);
  await unpaid(pg, buyer, 'BB-NEW', 1);
  const orders = new OrdersService(new OrdersRepository(db as never), undefined, notifications);

  await orders.expireUnpaidOrders();
  await orders.expireUnpaidOrders();

  const rows = await inbox(pg);
  assert.deepEqual(
    rows.map((row) => [row.user_id, row.kind, row.dedupe_key]),
    [[buyer, 'order_cancelled', 'order:BB-OLD:cancelled']],
  );
  assert.match(rows[0]!.body, /wasn't paid within 3 days/);
});

test('buyers who cancel their own order are not told what they just did', async () => {
  const { buyer, db, notifications, pg } = await setup();
  await unpaid(pg, buyer, 'BB-MINE', 0);
  const orders = new OrdersService(new OrdersRepository(db as never), undefined, notifications);

  const cancelled = await orders.cancel('BB-MINE', buyer);

  assert.equal(cancelled.status, 'cancelled');
  assert.equal((await inbox(pg)).length, 0);
});

test('if the notification step fails, the expiry does not cancel the order either', async () => {
  const { buyer, db, pg } = await setup();
  await unpaid(pg, buyer, 'BB-OLD', 4);
  const repository = new OrdersRepository(db as never);
  const [stale] = await repository.listStaleUnpaid(new Date(), 10);

  await assert.rejects(
    repository.cancelUnpaid(stale!.id, null, async () => {
      throw new Error('notification step failed');
    }),
  );

  const [row] = (
    await pg.query<{ status: string }>(
      `select status from orders.orders where order_code = 'BB-OLD'`,
    )
  ).rows;
  assert.equal(row?.status, 'placed');
  assert.equal((await inbox(pg)).length, 0);
});

test('a cancel that loses the race runs no notification step', async () => {
  const { buyer, db, pg } = await setup();
  await unpaid(pg, buyer, 'BB-OLD', 4);
  const repository = new OrdersRepository(db as never);
  const [stale] = await repository.listStaleUnpaid(new Date(), 10);
  assert.ok(await repository.cancelUnpaid(stale!.id, null));

  let ran = false;
  const again = await repository.cancelUnpaid(stale!.id, null, async () => {
    ran = true;
  });

  assert.equal(again, null, 'already cancelled: nothing matched');
  assert.equal(ran, false);
});

test('a full refund of a confirmed order tells the seller not to send it', async (t) => {
  const { admin, pg, refunds, sellerUser } = await setup();
  stubCashfree(t, 'SUCCESS');

  await refunds.refund('BB-0001', refund(TOTAL_PAISE), admin);

  const toSeller = (await inbox(pg)).find((row) => row.user_id === sellerUser);
  assert.match(toSeller?.body ?? '', /Don't send it\.$/);
});
