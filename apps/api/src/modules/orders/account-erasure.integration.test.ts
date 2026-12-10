import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { countOpenOrders } from './account-erasure.js';

/**
 * Which orders stop a person deleting their account, against real Postgres
 * and the real migrations. A paid order that is confirmed or out for delivery
 * does, for as long as it takes. So does a pay-on-delivery order, but only for
 * 14 days after it was placed: nothing can cancel one yet, so one nobody will
 * deliver would otherwise block for ever. An online checkout nobody paid for,
 * or an order already refunded in full, never does.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

type Status = 'placed' | 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';
type Payment = 'unpaid' | 'pending' | 'paid' | 'refunded';
type Placed = {
  /** False for a pay-on-delivery order: it never reached Cashfree. */
  viaGateway?: boolean;
  daysAgo?: number;
  /** The seller is on a line of the order, not on the order itself. */
  sellerOnLine?: boolean;
};

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;
  const buyerId = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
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
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA');
     insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing;`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(
    `insert into catalogue.offers (sku_id, price_paise, stock_qty) values ($1, 40000, 40) returning id`,
    [skuId],
  );

  let made = 0;
  const order = async (
    status: Status,
    payment: Payment,
    { viaGateway = true, daysAgo = 0, sellerOnLine = false }: Placed = {},
  ) => {
    made += 1;
    // A paid order always has the payment that proves it (orders_paid_needs_evidence).
    const hasPayment = payment === 'paid' || payment === 'refunded';
    const orderId = await one(
      `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
         delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
         total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at, placed_at)
       values ($1, $2, $3, $4, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
         100000, 0, 0, 100000, $5, $6, $7, $8, now() - make_interval(days => $9))
       returning id`,
      [
        buyerId,
        sellerOnLine ? null : sellerId,
        `BB-${String(made).padStart(4, '0')}`,
        status,
        payment,
        viaGateway ? `cf_${made}` : null,
        hasPayment ? `pay_${made}` : null,
        hasPayment ? new Date() : null,
        daysAgo,
      ],
    );
    if (sellerOnLine) {
      await pg.query(
        `insert into orders.order_items (order_id, offer_id, sku_id, seller_id, name, sku_code, unit,
           unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise,
           commission_bp, commission_paise)
         values ($1, $2, $3, $4, 'OPC 53', 'CEM-1', 'bag', 40000, 2800, 5, 200000, 56000, 250, 5000)`,
        [orderId, offerId, skuId, sellerId],
      );
    }
  };

  const open = async () => ({
    buyer: await countOpenOrders(db as never, buyerId, null),
    seller: await countOpenOrders(db as never, sellerUser, sellerId),
  });

  return { order, open };
}

test('a pay-on-delivery order blocks the buyer and the seller for 14 days after it is placed', async () => {
  const { order, open } = await setup();
  await order('placed', 'unpaid', { viaGateway: false });
  await order('placed', 'unpaid', { viaGateway: false, daysAgo: 13 });

  assert.deepEqual(await open(), { buyer: 2, seller: 2 });
});

test('a pay-on-delivery order placed more than 14 days ago no longer blocks', async () => {
  const { order, open } = await setup();
  await order('placed', 'unpaid', { viaGateway: false, daysAgo: 15 });

  assert.deepEqual(await open(), { buyer: 0, seller: 0 });
});

test('an online checkout nobody paid for does not block', async () => {
  const { order, open } = await setup();
  // Opening Cashfree's checkout marks the order pending; walking away leaves it there.
  await order('placed', 'pending');

  assert.deepEqual(await open(), { buyer: 0, seller: 0 });
});

test('an undelivered order already refunded in full does not block', async () => {
  const { order, open } = await setup();
  // Refunded before refunds cancelled the order, so it is still marked as moving.
  await order('confirmed', 'refunded');
  await order('dispatched', 'refunded');

  assert.deepEqual(await open(), { buyer: 0, seller: 0 });
});

test('a paid order that is confirmed or out for delivery blocks however old it is', async () => {
  const { order, open } = await setup();
  await order('confirmed', 'paid');
  await order('dispatched', 'paid', { daysAgo: 30 });

  assert.deepEqual(await open(), { buyer: 2, seller: 2 });
});

test('a seller is blocked by a paid order carrying one of their lines, not by a refunded one', async () => {
  const { order, open } = await setup();
  await order('confirmed', 'paid', { sellerOnLine: true });
  await order('dispatched', 'refunded', { sellerOnLine: true });

  assert.deepEqual(await open(), { buyer: 1, seller: 1 });
});

test('a delivered or cancelled order does not block', async () => {
  const { order, open } = await setup();
  await order('delivered', 'paid');
  await order('cancelled', 'refunded');
  await order('cancelled', 'unpaid', { viaGateway: false });

  assert.deepEqual(await open(), { buyer: 0, seller: 0 });
});
