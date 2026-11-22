import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { DeliveryRepository } from '../delivery/delivery.repository.js';
import { orderAudience } from '../orders/orders.repository.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';
import { orderDelivered, orderDeliveredToSeller, orderDispatched } from './order-messages.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * The real delivery repository, the real migrations, real Postgres.
 *
 * The services' own tests use fakes, so they cannot see the part this
 * feature rests on: that a notification commits with the delivery that
 * caused it, rolls back with it, and reaches the right two accounts.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    ((await pg.query<{ id: string }>(sql, params)).rows[0] as { id: string }).id;

  const buyer = await one(`insert into identity.users (phone) values ('+919800000001') returning id`);
  const sellerUser = await one(`insert into identity.users (phone) values ('+919800000002') returning id`);
  const driver = await one(`insert into identity.users (phone, role) values ('+919800000003', 'driver') returning id`);
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-1') returning id`,
    [sellerUser],
  );
  const seller = await one(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Dharwad Traders') returning id`,
    [sellerUser, application],
  );
  await pg.query(`insert into catalogue.brands (slug, name) values ('ultratech', 'UltraTech')`);
  await pg.query(`insert into geo.pincodes (pincode, district, state) values ('580021', 'Dharwad', 'Karnataka')`);
  const sku = await one(
    `insert into catalogue.skus (sku_code, name, category, brand, unit) values ('mat-101', 'UltraTech Cement', 'cement', 'ultratech', 'bag') returning id`,
  );
  const offer = await one(
    `insert into catalogue.offers (sku_id, seller_id, price_paise) values ($1, $2, 38000) returning id`,
    [sku, seller],
  );
  const order = await one(
    `insert into orders.orders
       (order_code, user_id, seller_id, status, payment_status, razorpay_payment_id, paid_at,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise)
     values ('BNB-2026-000123', $1, $2, 'confirmed', 'paid', 'pay_test_1', now(), 'Anand', '9800000001',
             '580021', '3rd Cross, Vidyanagar', 'Tomorrow morning', 3800000, 1064000, 25000, 4889000)
     returning id`,
    [buyer, seller],
  );
  for (const quantity of [100, 2]) {
    await pg.query(
      `insert into orders.order_items
         (order_id, sku_id, offer_id, sku_code, name, unit, unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise)
       values ($1, $2, $3, 'mat-101', 'UltraTech Cement', 'bag', 38000, 2800, $4, 38000 * $4, 10640 * $4)`,
      [order, sku, offer, quantity],
    );
  }

  const notifications = new NotificationsService(new NotificationsRepository());
  return { pg, db, buyer, sellerUser, driver, order, notifications, repository: new DeliveryRepository(db as never) };
}

const inbox = async (pg: PGlite) =>
  (
    await pg.query<{ user_id: string; kind: string; body: string }>(
      'select user_id, kind, body from notifications.notifications order by created_at, kind',
    )
  ).rows;

test('the audience is the buyer and the seller\'s own account, with the real totals', async () => {
  const { db, buyer, sellerUser, order } = await setup();

  const audience = await orderAudience(db as never, order);

  assert.deepEqual(audience, {
    orderCode: 'BNB-2026-000123',
    buyerUserId: buyer,
    sellerUserId: sellerUser,
    totalPaise: 4_889_000,
    itemCount: 2,
  });
});

test('taking a job tells the buyer it is on the way — once', async () => {
  const { pg, buyer, driver, notifications, repository } = await setup();
  const hook = async (tx: never, audience: Parameters<typeof orderDispatched>[0]) => {
    await notifications.record(tx, orderDispatched(audience));
  };

  const taken = await repository.dispatch('BNB-2026-000123', driver, '486946', hook as never);
  const again = await repository.dispatch('BNB-2026-000123', driver, '111111', hook as never);

  assert.deepEqual(taken, { orderCode: 'BNB-2026-000123' }, 'and no delivery code comes back');
  assert.equal(again, null, 'a second take matches nothing');
  const rows = await inbox(pg);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.user_id, buyer);
  assert.equal(rows[0]?.kind, 'order_dispatched');
  assert.doesNotMatch(rows[0]?.body ?? '', /486946/, 'the code is never in the notification');
});

test('delivering tells the buyer their window and the seller their date', async () => {
  const { pg, buyer, sellerUser, driver, notifications, repository } = await setup();
  await repository.dispatch('BNB-2026-000123', driver, '486946');

  await repository.deliver('BNB-2026-000123', driver, 'otp', 3, async (tx, audience, { payoutReleaseAt }) => {
    await notifications.record(tx, orderDelivered(audience, 3));
    const seller = orderDeliveredToSeller(audience, payoutReleaseAt);
    if (seller) await notifications.record(tx, seller);
  });

  const rows = await inbox(pg);
  const toBuyer = rows.find((r) => r.kind === 'order_delivered');
  const toSeller = rows.find((r) => r.kind === 'order_delivered_seller');
  assert.equal(toBuyer?.user_id, buyer);
  assert.match(toBuyer?.body ?? '', /within 3 days/);
  assert.equal(toSeller?.user_id, sellerUser);
  assert.match(toSeller?.body ?? '', /payment is released on \d{1,2} [A-Z][a-z]{2} \d{4}/);
});

test('if the notification step fails, the delivery is not recorded either', async () => {
  // One transaction: nobody is told about a delivery that did not happen,
  // and no delivery happens that somebody was meant to be told about.
  const { pg, driver, repository } = await setup();
  await repository.dispatch('BNB-2026-000123', driver, '486946');

  await assert.rejects(
    repository.deliver('BNB-2026-000123', driver, 'otp', 3, async () => {
      throw new Error('notification step failed');
    }),
  );

  const [order] = (
    await pg.query<{ status: string; payout_release_at: string | null }>(
      `select status, payout_release_at from orders.orders where order_code = 'BNB-2026-000123'`,
    )
  ).rows;
  assert.equal(order?.status, 'dispatched', 'still out for delivery');
  assert.equal(order?.payout_release_at, null, 'and no payment clock started');
  assert.equal((await inbox(pg)).length, 0);
});
