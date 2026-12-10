import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { OrdersRepository } from './orders.repository.js';

/**
 * Payments that arrive at the same moment: Cashfree's webhook beside the
 * browser's callback, or two customers paying for the last bags.
 *
 * Only a real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */

/** One counted offer, and one order awaiting payment per entry in `quantities`. */
async function setup(t: TestContext, stock: number, quantities: number[]) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string) =>
    (await pool.query<{ id: string }>(statement)).rows[0]!.id;

  const userId = await one(
    `insert into identity.users (phone) values ('+919800000701') returning id`,
  );
  await pool.query(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pool.query(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(`insert into catalogue.offers (sku_id, price_paise, stock_qty)
    values ('${skuId}', 40000, ${stock}) returning id`);

  for (const [index, quantity] of quantities.entries()) {
    const subtotal = 40000 * quantity;
    const orderId = await one(`insert into orders.orders (user_id, order_code, delivery_name,
        delivery_phone, delivery_pincode, delivery_address, delivery_slot, subtotal_paise,
        gst_paise, delivery_paise, total_paise, payment_status, gateway_order_id)
      values ('${userId}', 'BB-000${index}', 'Asha', '9800000001', '580020', 'Dharwad',
        'morning', ${subtotal}, 0, 0, ${subtotal}, 'pending', 'order_${index}') returning id`);
    await pool.query(`insert into orders.order_items (order_id, offer_id, sku_id, name, sku_code,
        unit, unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise)
      values ('${orderId}', '${offerId}', '${skuId}', 'OPC 53', 'CEM-1', 'bag', 40000, 0,
        ${quantity}, ${subtotal}, 0)`);
  }

  const offer = async () =>
    (
      await pool.query<{ stock_qty: number; in_stock: boolean }>(
        `select stock_qty, in_stock from catalogue.offers where id = $1`,
        [offerId],
      )
    ).rows[0]!;
  return { orders: new OrdersRepository(db), offer, pool };
}

test(
  'the same payment reported twice at once is recorded once and takes stock once',
  { skip: needsPostgresServer },
  async (t) => {
    const { orders, offer, pool } = await setup(t, 40, [5]);

    const results = await Promise.all([
      orders.markPaid('order_0', 'pay_A', 200000),
      orders.markPaid('order_0', 'pay_A', 200000),
    ]);

    assert.equal(results.filter((row) => row !== null).length, 1);
    assert.equal((await offer()).stock_qty, 35);
    const { rows } = await pool.query<{ paid: number }>(
      `select count(*)::int as paid from orders.orders where payment_status = 'paid'`,
    );
    assert.equal(rows[0]!.paid, 1);
  },
);

test(
  'two customers paying for the last bags at once both go through, and stock stops at zero',
  { skip: needsPostgresServer },
  async (t) => {
    const { orders, offer } = await setup(t, 6, [5, 5]);

    const results = await Promise.all([
      orders.markPaid('order_0', 'pay_A', 200000),
      orders.markPaid('order_1', 'pay_B', 200000),
    ]);

    assert.equal(results.filter((row) => row !== null).length, 2);
    assert.deepEqual(await offer(), { stock_qty: 0, in_stock: false });
  },
);
