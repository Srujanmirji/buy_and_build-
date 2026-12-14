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
 * The buyer's order says how much has been refunded: completed refunds only,
 * read for a whole page at once, against the real migrations.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

/** ₹2,560. */
const TOTAL_PAISE = 256_000;

async function setup() {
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
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  const order = (code: string, status: string, payment: string) =>
    one(
      `insert into orders.orders (user_id, order_code, status, delivery_name, delivery_phone, delivery_pincode,
          delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise, total_paise,
          payment_status, gateway_order_id, gateway_payment_id, paid_at)
        values ($1, $2, $3, 'Asha', '9800000001', '580020', 'Dharwad', 'morning', 200000, 56000, 0,
          ${TOTAL_PAISE}, $4, $2 || '-a1b2c3', 'pay_' || $2, now())
        returning id`,
      [buyer, code, status, payment],
    );
  let refunds = 0;
  const refund = (
    orderId: string,
    amountPaise: number,
    status: 'pending' | 'succeeded' | 'failed',
  ) =>
    pg.query(
      `insert into orders.refunds (order_id, refund_id, amount_paise, reason, status, requested_by, settled_at)
        values ($1, $2, $3, 'Damaged', $4, $5, ${status === 'pending' ? 'null' : 'now()'})`,
      [orderId, `rf${String((refunds += 1)).padStart(8, '0')}`, amountPaise, status, admin],
    );

  const service = new OrdersService(new OrdersRepository(db as never));
  return { buyer, order, pg, refund, service };
}

test('only completed refunds count, and a partial refund leaves the order paid', async () => {
  const { buyer, order, refund, service } = await setup();
  const id = await order('BB-0001', 'confirmed', 'paid');
  await refund(id, 50_000, 'succeeded');
  await refund(id, 20_000, 'pending');
  await refund(id, 30_000, 'failed');

  const mine = await service.findMine('BB-0001', buyer);

  assert.equal(mine.refundedPaise, 50_000);
  assert.equal(mine.paymentStatus, 'paid');
});

test('an order with no refunds says 0', async () => {
  const { buyer, order, service } = await setup();
  await order('BB-0001', 'confirmed', 'paid');

  assert.equal((await service.findMine('BB-0001', buyer)).refundedPaise, 0);
});

test('a fully refunded order says the whole total', async () => {
  const { buyer, order, refund, service } = await setup();
  const id = await order('BB-0001', 'cancelled', 'refunded');
  await refund(id, 200_000, 'succeeded');
  await refund(id, 56_000, 'succeeded');

  const mine = await service.findMine('BB-0001', buyer);

  assert.equal(mine.refundedPaise, TOTAL_PAISE);
  assert.equal(mine.paymentStatus, 'refunded');
});

test('the orders list carries each order its own refunds, read once for the page', async () => {
  const { buyer, order, pg, refund, service } = await setup();
  const first = await order('BB-0001', 'confirmed', 'paid');
  const second = await order('BB-0002', 'delivered', 'paid');
  await order('BB-0003', 'confirmed', 'paid');
  await refund(first, 10_000, 'succeeded');
  await refund(second, 25_000, 'succeeded');
  await refund(second, 5_000, 'succeeded');

  const queries: string[] = [];
  const original = pg.query.bind(pg);
  pg.query = ((sql: string, ...rest: unknown[]) => {
    queries.push(sql);
    return (original as (...args: unknown[]) => unknown)(sql, ...rest);
  }) as typeof pg.query;
  const list = await service.listMine(buyer);
  pg.query = original;

  const byCode = Object.fromEntries(list.map((one) => [one.orderCode, one.refundedPaise]));
  assert.deepEqual(byCode, { 'BB-0001': 10_000, 'BB-0002': 30_000, 'BB-0003': 0 });
  assert.equal(queries.filter((sql) => /orders"?\.?"?refunds/.test(sql)).length, 1);
});

test('cancelling an order already refunded and cancelled answers with the amount', async () => {
  const { buyer, order, refund, service } = await setup();
  const id = await order('BB-0001', 'cancelled', 'refunded');
  await refund(id, TOTAL_PAISE, 'succeeded');

  const answer = await service.cancel('BB-0001', buyer);

  assert.equal(answer.refundedPaise, TOTAL_PAISE);
});
