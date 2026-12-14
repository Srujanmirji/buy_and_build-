import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { PayoutsRepository } from '../payouts/payouts.repository.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import { countOpenOrders } from './account-erasure.js';
import { RefundsRepository } from './refunds.repository.js';
import { RefundsService } from './refunds.service.js';

/**
 * What a refund does to the seller's money and to the order, against real
 * Postgres and the real migrations: the seller gives back their share pro
 * rata, an undelivered order that is refunded in full is cancelled, and the
 * payout screens show what is left.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

process.env.CASHFREE_CLIENT_ID = 'TEST-refund-payouts';
process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';

let refundIds = 0;
const newRefundId = () => `rfpay${String((refundIds += 1)).padStart(6, '0')}`;

/**
 * ₹1,000 paid, of which the platform kept ₹100.01: amounts that do not divide
 * evenly, so rounding has somewhere to go wrong.
 */
const TOTAL = 100_000;
const COMMISSION = 10_001;
const SELLER_SHARE = TOTAL - COMMISSION;

type Delivery = 'undelivered' | 'released';

async function setup({
  delivery = 'undelivered',
  hasSeller = true,
}: { delivery?: Delivery; hasSeller?: boolean } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;
  const buyerId = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const adminId = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  const sellerUser = await one(
    `insert into identity.users (phone) values ('+919800000003') returning id`,
  );
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-1') returning id`,
    [sellerUser],
  );
  const sellerId = await one(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Dharwad Traders') returning id`,
    [sellerUser, application],
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  const released = delivery === 'released';
  const orderId = await one(
    `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
       delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
       total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at,
       delivered_at, payout_release_at)
     values ($1, $2, 'BB-0001', $3, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
       ${TOTAL}, 0, 0, ${TOTAL}, 'paid', 'cf_A', 'pay_1', now(),
       ${released ? `now() - interval '5 days', now() - interval '2 days'` : 'null, null'})
     returning id`,
    [buyerId, hasSeller ? sellerId : null, released ? 'delivered' : 'confirmed'],
  );
  // What markPaid writes for a seller's order.
  if (hasSeller) {
    await pg.query(
      `insert into payouts.ledger_entries
         (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
       values ($1, 'sale', ${SELLER_SHARE}, ${TOTAL}, ${COMMISSION}, $2, 'Order BB-0001')`,
      [sellerId, orderId],
    );
  }

  const repository = new RefundsRepository(db as never);
  const service = new RefundsService(repository);
  const payouts = new PayoutsService(new PayoutsRepository(db as never));

  const order = async () =>
    (
      await pg.query<{ payment_status: string; status: string }>(
        `select payment_status, status from orders.orders`,
      )
    ).rows[0]!;
  const refundEntries = async () =>
    (
      await pg.query<{ amount_paise: string; commission_paise: string; gross_paise: string }>(
        `select amount_paise, commission_paise, gross_paise from payouts.ledger_entries
          where entry_type = 'refund' order by created_at`,
      )
    ).rows.map((row) => ({
      amount: Number(row.amount_paise),
      commission: Number(row.commission_paise),
      gross: Number(row.gross_paise),
    }));
  const refund = (amountPaise: number) =>
    service.refund(
      'BB-0001',
      { amountPaise, reason: 'Goods damaged', refundId: newRefundId() },
      adminId,
    );

  return {
    adminId,
    buyerId,
    db,
    order,
    payouts,
    pg,
    refund,
    refundEntries,
    repository,
    sellerId,
    service,
  };
}

interface Call {
  body: { refund_id?: string } | undefined;
  url: string;
}

/** Replaces fetch for one test, so Cashfree is never really called. */
function stubCashfree(
  t: test.TestContext,
  answer: (call: Call) => { body: unknown; status?: number },
) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const { body, status = 200 } = answer({
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      url: String(input),
    });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
}

const cfRefund = (call: Call, status: string) => ({
  body: {
    cf_refund_id: 901,
    refund_id: call.body?.refund_id ?? call.url.split('/').pop(),
    refund_status: status,
    status_description: status === 'CANCELLED' ? 'Bank refused it' : 'ok',
  },
});

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

test('a full refund takes back the whole seller share and the platform returns its commission', async (t) => {
  const { refund, refundEntries } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(TOTAL);

  assert.deepEqual(await refundEntries(), [
    { amount: -SELLER_SHARE, commission: COMMISSION, gross: TOTAL },
  ]);
});

test('a full refund of an undelivered order cancels it, so neither account is blocked from deletion', async (t) => {
  const { buyerId, db, order, refund, sellerId } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));
  assert.equal(await countOpenOrders(db as never, buyerId, null), 1);

  await refund(TOTAL);

  assert.deepEqual(await order(), { payment_status: 'refunded', status: 'cancelled' });
  assert.equal(await countOpenOrders(db as never, buyerId, null), 0);
  assert.equal(await countOpenOrders(db as never, buyerId, sellerId), 0);
});

test('partial refunds share pro rata and add up exactly to a full refund', async (t) => {
  const { order, refund, refundEntries } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(33_333);
  // A partial refund leaves the order open and deliverable.
  assert.deepEqual(await order(), { payment_status: 'paid', status: 'confirmed' });
  // floor(89,999 × 33,333 / 100,000): the rounding goes the seller's way.
  assert.deepEqual(await refundEntries(), [{ amount: -29_999, commission: 3_334, gross: 33_333 }]);

  await refund(TOTAL - 33_333);

  const entries = await refundEntries();
  assert.equal(sum(entries.map((e) => e.amount)), -SELLER_SHARE);
  assert.equal(sum(entries.map((e) => e.commission)), COMMISSION);
  assert.equal(sum(entries.map((e) => e.gross)), TOTAL);
  assert.deepEqual(await order(), { payment_status: 'refunded', status: 'cancelled' });
});

test('a refund too small to move the seller share costs the seller nothing, and the rest still adds up', async (t) => {
  const { refund, refundEntries } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(1);
  assert.deepEqual(await refundEntries(), []);

  await refund(TOTAL - 1);
  assert.equal(sum((await refundEntries()).map((e) => e.amount)), -SELLER_SHARE);
});

test('a refund Cashfree refuses takes nothing from the seller and leaves the order alone', async (t) => {
  const { order, refund, refundEntries } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'CANCELLED'));

  const result = await refund(TOTAL);

  assert.equal(result.status, 'failed');
  assert.deepEqual(await refundEntries(), []);
  assert.deepEqual(await order(), { payment_status: 'paid', status: 'confirmed' });
});

test('a refund reported twice takes the seller share once', async (t) => {
  const { refund, refundEntries, repository } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'PENDING'));
  const opened = await refund(TOTAL);
  const outcome = { cfRefundId: '901', failureReason: null, status: 'succeeded' as const };

  // The webhook and the reconciler both report it.
  assert.notEqual(await repository.settle(opened.refundId, outcome), null);
  assert.equal(await repository.settle(opened.refundId, outcome), null);

  assert.equal((await refundEntries()).length, 1);
});

test('the database refuses a second entry for the same refund', async (t) => {
  const { pg, refund, sellerId } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));
  await refund(TOTAL);

  await assert.rejects(
    pg.query(
      `insert into payouts.ledger_entries
         (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, refund_id, note)
       select seller_id, 'refund', -1, 1, 0, order_id, refund_id, 'again'
         from payouts.ledger_entries where entry_type = 'refund'`,
    ),
    /payouts_one_entry_per_refund_idx/,
  );
  // And a refund entry that would add money is refused outright.
  await assert.rejects(
    pg.query(
      `insert into payouts.ledger_entries
         (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, refund_id, note)
       select $1, 'refund', 5, 5, 0, order_id, id, 'positive'
         from orders.refunds`,
      [sellerId],
    ),
    /payouts_refund_is_negative/,
  );
});

test("a refund on the platform's own stock charges nobody", async (t) => {
  const { order, refund, refundEntries } = await setup({ hasSeller: false });
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(TOTAL);

  assert.deepEqual(await refundEntries(), []);
  assert.deepEqual(await order(), { payment_status: 'refunded', status: 'cancelled' });
});

test('the due list shows a partly refunded order net, and drops one refunded in full', async (t) => {
  const { order, payouts, refund } = await setup({ delivery: 'released' });
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(33_333);

  const [row] = (await payouts.due()).items;
  assert.equal(row?.orderCode, 'BB-0001');
  assert.equal(row?.amountPaise, SELLER_SHARE - 29_999);
  assert.equal(row?.grossPaise, TOTAL);
  assert.equal(row?.commissionPaise, COMMISSION - 3_334);
  assert.equal(row?.refundedPaise, 33_333);
  assert.equal(row!.amountPaise + row!.commissionPaise + row!.refundedPaise, TOTAL);

  await refund(TOTAL - 33_333);

  assert.deepEqual((await payouts.due()).items, []);
  // Delivered stays delivered: a refund does not undo a delivery.
  assert.deepEqual(await order(), { payment_status: 'refunded', status: 'delivered' });
});

test('the due list counts a refund too small to reach the ledger', async (t) => {
  const { payouts, refund, refundEntries } = await setup({ delivery: 'released' });
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(1);
  await refund(33_333);
  assert.equal((await refundEntries()).length, 1);

  const [row] = (await payouts.due()).items;
  assert.equal(row?.refundedPaise, 33_334);
  // floor(89,999 × 33,334 / 100,000) = 30,000 comes back from the seller.
  assert.equal(row?.amountPaise, SELLER_SHARE - 30_000);
  assert.equal(row?.commissionPaise, TOTAL - 33_334 - (SELLER_SHARE - 30_000));
});

test('the due list counts only completed refunds, and several do not multiply the row', async (t) => {
  const { payouts, refund } = await setup({ delivery: 'released' });
  let answer: 'SUCCESS' | 'CANCELLED' | 'PENDING' = 'SUCCESS';
  stubCashfree(t, (call) => cfRefund(call, answer));

  await refund(1);
  await refund(1);
  await refund(10_000);
  answer = 'CANCELLED';
  await refund(5_000);
  answer = 'PENDING';
  await refund(7_000);

  const { items, total } = await payouts.due();
  assert.equal(total, 1);
  assert.equal(items.length, 1);
  assert.equal(items[0]?.grossPaise, TOTAL);
  assert.equal(items[0]?.refundedPaise, 10_002);
  assert.equal(items[0]?.amountPaise, 80_998);
  assert.equal(items[0]?.commissionPaise, 9_000);
});

test('balances net refunds into the bucket of their order', async (t) => {
  const { payouts, refund } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));

  await refund(33_333);

  const [row] = await payouts.balances();
  assert.equal(row?.awaitingDeliveryPaise, SELLER_SHARE - 29_999);
  assert.equal(row?.owedNowPaise, 0);
});

test('a refund after the seller was paid leaves the seller owing it back', async (t) => {
  const { payouts, pg, refund, sellerId } = await setup({ delivery: 'released' });
  stubCashfree(t, (call) => cfRefund(call, 'SUCCESS'));
  await pg.query(
    `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, note)
     values ($1, 'payout', -${SELLER_SHARE}, 'Bank transfer')`,
    [sellerId],
  );
  assert.equal((await payouts.balances())[0]?.owedNowPaise, 0);

  await refund(33_333);

  const [row] = await payouts.balances();
  assert.equal(row?.releasablePaise, SELLER_SHARE - 29_999);
  assert.equal(row?.owedNowPaise, -29_999);
});

test('one refund Cashfree keeps failing on does not hold up the others', async (t) => {
  const { pg, refund, service } = await setup();
  stubCashfree(t, (call) => cfRefund(call, 'PENDING'));
  const stuck = await refund(10_000);
  const fine = await refund(20_000);
  await pg.exec(`update orders.refunds set created_at = now() - interval '1 hour'`);
  // The stuck refund is the oldest, so it is asked about first.
  await pg.query(
    `update orders.refunds set created_at = created_at - interval '1 hour' where refund_id = $1`,
    [stuck.refundId],
  );

  stubCashfree(t, (call) =>
    call.url.endsWith(`/${stuck.refundId}`)
      ? { body: { message: 'internal error' }, status: 500 }
      : cfRefund(call, 'SUCCESS'),
  );
  const result = await service.reconcilePendingRefunds();

  assert.equal(result.checked, 2);
  assert.equal(result.settled, 1);
  assert.deepEqual(
    result.failures.map((failure) => failure.id),
    [stuck.refundId],
  );
  const statuses = (
    await pg.query<{ refund_id: string; status: string }>(
      `select refund_id, status from orders.refunds`,
    )
  ).rows;
  assert.equal(statuses.find((r) => r.refund_id === fine.refundId)?.status, 'succeeded');
  assert.equal(statuses.find((r) => r.refund_id === stuck.refundId)?.status, 'pending');
});
