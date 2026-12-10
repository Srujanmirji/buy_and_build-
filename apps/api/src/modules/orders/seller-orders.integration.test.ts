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
 * A seller's order list against real Postgres: whose orders appear, what is
 * left out of them, and what the seller keeps.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

/** Two sellers. Dharwad Traders has three orders, Hubli Cement one. */
async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;

  const buyerId = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const seller = async (phone: string, reference: string, name: string) => {
    const userId = await one(`insert into identity.users (phone) values ($1) returning id`, [
      phone,
    ]);
    const application = await one(
      `insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id`,
      [userId, reference],
    );
    return one(
      `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, $3) returning id`,
      [userId, application, name],
    );
  };
  const dharwad = await seller('+919800000002', 'BNB-SELLER-1', 'Dharwad Traders');
  const hubli = await seller('+919800000003', 'BNB-SELLER-2', 'Hubli Cement');

  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pg.exec(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(
    `insert into catalogue.offers (sku_id, price_paise, stock_qty) values ($1, 40000, 40) returning id`,
    [skuId],
  );

  const order = async (
    sellerId: string,
    code: string,
    status: string,
    minutesAgo: number,
    commissionPaise: number,
  ) => {
    const orderId = await one(
      `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
         delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
         total_paise, payment_status, gateway_payment_id, paid_at, placed_at)
       values ($1, $2, $3, $4, 'Asha Patil', '9800000001', '580020', '12 Station Road, Dharwad', 'morning',
         200000, 56000, 25000, 281000, 'paid', 'pay_' || $3, now(), now() - ($5 || ' minutes')::interval)
       returning id`,
      [buyerId, sellerId, code, status, String(minutesAgo)],
    );
    await pg.query(
      `insert into orders.order_items (order_id, offer_id, sku_id, seller_id, name, sku_code, unit,
         unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise,
         commission_bp, commission_paise)
       values ($1, $2, $3, $4, 'OPC 53', 'CEM-1', 'bag', 40000, 2800, 5, 200000, 56000, 250, $5)`,
      [orderId, offerId, skuId, sellerId, commissionPaise],
    );
  };

  await order(dharwad, 'BB-0001', 'delivered', 30, 7025);
  await order(dharwad, 'BB-0002', 'confirmed', 20, 7025);
  await order(dharwad, 'BB-0003', 'confirmed', 10, 7025);
  await order(hubli, 'BB-0004', 'confirmed', 5, 9999);

  return { dharwad, hubli, service: new OrdersService(new OrdersRepository(db as never)) };
}

test('a seller sees only his own orders, newest first', async () => {
  const { dharwad, service } = await setup();

  const page = await service.listForSeller(dharwad, {});

  assert.deepEqual(
    page.items.map((order) => order.orderCode),
    ['BB-0003', 'BB-0002', 'BB-0001'],
  );
  assert.equal(page.total, 3);
  assert.deepEqual(page.counts, {
    placed: 0,
    confirmed: 2,
    dispatched: 0,
    delivered: 1,
    cancelled: 0,
  });
});

test('the buyer name, phone and address are not in what a seller gets back', async () => {
  const { dharwad, service } = await setup();

  const body = JSON.stringify(await service.listForSeller(dharwad, {}));

  assert.equal(body.includes('Asha'), false);
  assert.equal(body.includes('9800000001'), false);
  assert.equal(body.includes('Station Road'), false);
  // The pincode stays: it says how far the goods are going, not to whom.
  assert.equal(body.includes('580020'), true);
});

test('the seller share is the total less the commission on each line', async () => {
  const { hubli, service } = await setup();

  const [order] = (await service.listForSeller(hubli, {})).items;

  assert.equal(order?.totalPaise, 281000);
  assert.equal(order?.commissionPaise, 9999);
  assert.equal(order?.sellerSharePaise, 281000 - 9999);
  assert.deepEqual(order?.items, [
    {
      skuCode: 'CEM-1',
      name: 'OPC 53',
      unit: 'bag',
      quantity: 5,
      unitPricePaise: 40000,
      lineSubtotalPaise: 200000,
      lineGstPaise: 56000,
    },
  ]);
});

test('a status filter narrows the page but leaves the counts whole', async () => {
  const { dharwad, service } = await setup();

  const page = await service.listForSeller(dharwad, { status: 'delivered' });

  assert.deepEqual(
    page.items.map((order) => order.orderCode),
    ['BB-0001'],
  );
  assert.equal(page.total, 1);
  assert.equal(page.counts.confirmed, 2);
});

test('pages by limit, newest first', async () => {
  const { dharwad, service } = await setup();

  const second = await service.listForSeller(dharwad, { page: '2', limit: '2' });

  assert.deepEqual(
    second.items.map((order) => order.orderCode),
    ['BB-0001'],
  );
  assert.equal(second.page, 2);
  assert.equal(second.limit, 2);
  assert.equal(second.total, 3);
});

test('an unknown status is refused, not read as every status', async () => {
  const { dharwad, service } = await setup();

  await assert.rejects(service.listForSeller(dharwad, { status: 'shipped' }), {
    code: 'INVALID_FILTER',
  });
});
