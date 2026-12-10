import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { PayoutsRepository } from './payouts.repository.js';

/**
 * Two admins recording payouts for the same seller at the same moment.
 *
 * Only a real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */
async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string, params: unknown[] = []) =>
    (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;

  const buyerId = await one(
    `insert into identity.users (phone) values ('+919800000801') returning id`,
  );
  const adminId = await one(
    `insert into identity.users (phone) values ('+919800000802') returning id`,
  );
  const owner = await one(
    `insert into identity.users (phone) values ('+919800000803') returning id`,
  );
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-1') returning id`,
    [owner],
  );
  const sellerId = await one(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Dharwad Traders') returning id`,
    [owner, application],
  );
  await pool.query(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  /** A delivered, paid order past its hold, and its sale row. */
  const order = async (code: string, share: number, seller = sellerId) => {
    const orderId = await one(
      `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
         delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
         total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at, delivered_at,
         payout_release_at)
       values ($1, $2, $3, 'delivered', 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
         $4, 0, 0, $4, 'paid', 'cf_' || $3, 'pay_' || $3, now() - interval '10 days',
         now() - interval '5 days', now() - interval '2 days')
       returning id`,
      [buyerId, seller, code, share],
    );
    await pool.query(
      `insert into payouts.ledger_entries
         (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
       values ($1, 'sale', $2, $2, 0, $3, 'Sale')`,
      [seller, share, orderId],
    );
    return orderId;
  };

  const record = (repository: PayoutsRepository, orderCodes: string[], amountPaise: number) =>
    repository.recordPayout({
      payoutId: randomUUID(),
      sellerId,
      orderCodes,
      reference: 'UTR0001',
      amountPaise,
      adminId,
    });

  /**
   * Runs both calls while a third connection blocks ledger inserts (reads go
   * through), and lets go only once both are waiting. Without the payout locks
   * both read the same balances first, which is the race being tested; with
   * them, the second waits for the first to commit and reads afterwards.
   */
  const raced = async <T>(calls: [() => Promise<T>, () => Promise<T>]) => {
    const gate = await pool.connect();
    try {
      await gate.query('begin');
      await gate.query('lock table payouts.ledger_entries in share row exclusive mode');
      const running = Promise.all(calls.map((call) => call()));
      for (let waited = 0; ; waited += 1) {
        const { rows } = await pool.query<{ n: number }>(
          `select count(*)::int as n from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if (rows[0]!.n >= 2) break;
        assert.ok(waited < 200, 'both payouts should be waiting on a lock');
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      await gate.query('commit');
      return await running;
    } finally {
      gate.release();
    }
  };

  const otherSeller = async () => {
    const otherOwner = await one(
      `insert into identity.users (phone) values ('+919800000804') returning id`,
    );
    const otherApplication = await one(
      `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-2') returning id`,
      [otherOwner],
    );
    return one(
      `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Hubballi Steel') returning id`,
      [otherOwner, otherApplication],
    );
  };

  return { db, pool, one, order, otherSeller, record, raced, sellerId, adminId };
}

test(
  'the same order recorded by two admins at once is paid once',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool, order, record, raced } = await setup(t);
    const orderId = await order('BB-0001', 50_000);
    const repository = new PayoutsRepository(db);

    const results = await raced([
      () => record(repository, ['BB-0001'], 50_000),
      () => record(repository, ['BB-0001'], 50_000),
    ]);

    assert.equal(results.filter((result) => result.ok).length, 1);
    const { rows } = await pool.query<{ n: string }>(
      `select count(*) as n from payouts.ledger_entries where order_id = $1 and entry_type = 'payout'`,
      [orderId],
    );
    assert.equal(Number(rows[0]!.n), 1);
  },
);

test(
  'money owed back is netted by only one of two batches recorded at once',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool, order, record, raced, sellerId } = await setup(t);
    const repository = new PayoutsRepository(db);
    const owed = await order('BB-0001', 50_000);
    assert.ok((await record(repository, ['BB-0001'], 50_000)).ok);
    // Refunded after the seller was paid: ₹100 owed back.
    await pool.query(
      `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, order_id, note)
       values ($1, 'adjustment', -10000, $2, 'Owed back after a refund, for the test')`,
      [sellerId, owed],
    );
    await order('BB-0002', 30_000);
    await order('BB-0003', 40_000);

    // Each admin expects to take the ₹100 off their own batch.
    const results = await raced([
      () => record(repository, ['BB-0002'], 20_000),
      () => record(repository, ['BB-0003'], 30_000),
    ]);

    assert.equal(results.filter((result) => result.ok).length, 1);
    const { rows } = await pool.query<{ net: string }>(
      `select sum(amount_paise) as net from payouts.ledger_entries where order_id = $1`,
      [owed],
    );
    assert.equal(Number(rows[0]!.net), 0);
  },
);

test(
  'one payout id sent for two sellers at once becomes one batch, not two',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool, order, otherSeller, raced, sellerId, adminId } = await setup(t);
    const repository = new PayoutsRepository(db);
    const other = await otherSeller();
    await order('BB-0001', 50_000);
    await order('BB-0002', 30_000, other);
    const payoutId = randomUUID();
    const send = (seller: string, code: string, amountPaise: number) => () =>
      repository.recordPayout({
        payoutId,
        sellerId: seller,
        orderCodes: [code],
        reference: 'UTR0001',
        amountPaise,
        adminId,
      });

    const results = await raced([
      send(sellerId, 'BB-0001', 50_000),
      send(other, 'BB-0002', 30_000),
    ]);

    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.deepEqual(
      results.filter((result) => !result.ok).map((result) => !result.ok && result.refusal),
      ['PAYOUT_ID_REUSED'],
    );
    const { rows } = await pool.query<{ sellers: number }>(
      `select count(distinct seller_id)::int as sellers from payouts.ledger_entries where payout_batch_id = $1`,
      [payoutId],
    );
    assert.equal(rows[0]!.sellers, 1);
  },
);
