import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { AdminRepository } from './admin.repository.js';

/**
 * The admin Deliveries list: paid orders nobody has delivered yet, and
 * orders refunded while a driver had them. Never the customer's code, name,
 * phone or address.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

const BUYER_PHONE = '9812345678';

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    ((await pg.query<{ id: string }>(sql, params)).rows[0] as { id: string }).id;

  const buyer = await one(
    `insert into identity.users (phone) values ('+91${BUYER_PHONE}') returning id`,
  );
  const sellerUser = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  const admin = await one(
    `insert into identity.users (phone, role, full_name) values ('+919800000003', 'admin', 'Meera Admin') returning id`,
  );
  const driver = await one(
    `insert into identity.users (phone, role, full_name) values ('+919800000004', 'driver', 'Ravi Driver') returning id`,
  );
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-1') returning id`,
    [sellerUser],
  );
  const seller = await one(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, 'Dharwad Traders') returning id`,
    [sellerUser, application],
  );
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values ('580021', 'Dharwad', 'Karnataka')`,
  );

  let serial = 0;
  /** One order; paid `paidMinutesAgo` minutes ago unless unpaid. */
  const order = async (fields: {
    status: string;
    payment: string;
    paidMinutesAgo?: number;
    driverId?: string;
    dispatchedMinutesAgo?: number;
    delivered?: boolean;
  }) => {
    serial += 1;
    const code = `BNB-2026-${String(serial).padStart(6, '0')}`;
    const paid = fields.payment === 'paid' || fields.payment === 'refunded';
    await pg.query(
      `insert into orders.orders
         (order_code, user_id, seller_id, status, payment_status, gateway_payment_id, paid_at,
          delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
          subtotal_paise, gst_paise, delivery_paise, total_paise,
          driver_id, dispatched_at, delivered_at, delivery_code)
       values ($1, $2, $3, $4, $5, $6, $7,
               'Anand Kulkarni', '${BUYER_PHONE}', '580021', '3rd Cross, Vidyanagar', 'Tomorrow morning',
               3800000, 1064000, 25000, 4889000,
               $8, $9, $10, '482913')`,
      [
        code,
        buyer,
        seller,
        fields.status,
        fields.payment,
        paid ? `pay_${serial}` : null,
        paid ? new Date(Date.now() - (fields.paidMinutesAgo ?? 60) * 60_000) : null,
        fields.driverId ?? null,
        fields.dispatchedMinutesAgo === undefined
          ? null
          : new Date(Date.now() - fields.dispatchedMinutesAgo * 60_000),
        fields.delivered ? new Date() : null,
      ],
    );
    return code;
  };

  return { pg, repository: new AdminRepository(db as never), admin, driver, order };
}

const codes = (page: { items: { orderCode: string }[] }) => page.items.map((row) => row.orderCode);

test('paid orders not yet delivered are listed, oldest payment first; nothing else is', async () => {
  const { repository, admin, driver, order } = await setup();
  const waiting = await order({ status: 'confirmed', payment: 'paid', paidMinutesAgo: 30 });
  const older = await order({ status: 'confirmed', payment: 'paid', paidMinutesAgo: 90 });
  const withDriver = await order({
    status: 'dispatched',
    payment: 'paid',
    paidMinutesAgo: 60,
    driverId: driver,
    dispatchedMinutesAgo: 10,
  });
  const withAdmin = await order({
    status: 'dispatched',
    payment: 'paid',
    paidMinutesAgo: 45,
    driverId: admin,
    dispatchedMinutesAgo: 5,
  });
  await order({ status: 'placed', payment: 'pending' });
  await order({ status: 'confirmed', payment: 'pending' });
  await order({ status: 'cancelled', payment: 'refunded' });
  await order({ status: 'cancelled', payment: 'failed' });
  await order({
    status: 'delivered',
    payment: 'paid',
    driverId: driver,
    dispatchedMinutesAgo: 50,
    delivered: true,
  });

  const page = await repository.deliveriesForAdmin({ view: 'open', limit: 25, offset: 0 });

  assert.deepEqual(codes(page), [older, withDriver, withAdmin, waiting]);
  assert.equal(page.hasMore, false);
  const byCode = Object.fromEntries(page.items.map((row) => [row.orderCode, row]));
  assert.deepEqual(byCode[withDriver]!.collectedBy, {
    id: driver,
    name: 'Ravi Driver',
    role: 'driver',
  });
  assert.deepEqual(byCode[withAdmin]!.collectedBy, {
    id: admin,
    name: 'Meera Admin',
    role: 'admin',
  });
  assert.equal(byCode[waiting]!.collectedBy, null);
  assert.deepEqual(
    { ...byCode[waiting]!, paidAt: undefined },
    {
      orderCode: waiting,
      status: 'confirmed',
      paidAt: undefined,
      sellerName: 'Dharwad Traders',
      deliveryPincode: '580021',
      deliverySlot: 'Tomorrow morning',
      totalPaise: 4_889_000,
      dispatchedAt: null,
      collectedBy: null,
    },
  );
});

test("no row carries the customer's code, attempts, lock, name, phone or address", async () => {
  const { repository, driver, order } = await setup();
  await order({ status: 'confirmed', payment: 'paid' });
  await order({ status: 'dispatched', payment: 'paid', driverId: driver, dispatchedMinutesAgo: 5 });
  await order({
    status: 'cancelled',
    payment: 'refunded',
    driverId: driver,
    dispatchedMinutesAgo: 5,
  });

  for (const view of ['open', 'returns'] as const) {
    const page = await repository.deliveriesForAdmin({ view, limit: 25, offset: 0 });
    assert.ok(page.items.length > 0, view);
    const json = JSON.stringify(page);
    for (const leak of [
      '482913',
      BUYER_PHONE,
      'Anand',
      'Vidyanagar',
      'deliveryCode',
      'Attempts',
      'LockedUntil',
    ]) {
      assert.ok(!json.includes(leak), `${view}: ${leak}`);
    }
  }
});

test('returns lists only orders refunded in full while a driver had them', async () => {
  const { repository, driver, order } = await setup();
  const out = await order({
    status: 'cancelled',
    payment: 'refunded',
    driverId: driver,
    dispatchedMinutesAgo: 20,
  });
  const earlier = await order({
    status: 'cancelled',
    payment: 'refunded',
    driverId: driver,
    dispatchedMinutesAgo: 40,
  });
  await order({ status: 'cancelled', payment: 'refunded' });
  await order({ status: 'dispatched', payment: 'paid', driverId: driver, dispatchedMinutesAgo: 5 });
  await order({
    status: 'delivered',
    payment: 'paid',
    driverId: driver,
    dispatchedMinutesAgo: 50,
    delivered: true,
  });

  const page = await repository.deliveriesForAdmin({ view: 'returns', limit: 25, offset: 0 });

  assert.deepEqual(codes(page), [earlier, out]);
  assert.deepEqual(page.items[0]!.collectedBy, { id: driver, name: 'Ravi Driver', role: 'driver' });
});

test('pages follow one another with nothing repeated or skipped, even when paid at the same moment', async () => {
  const { pg, repository, order } = await setup();
  const all = [];
  for (let n = 0; n < 5; n += 1) all.push(await order({ status: 'confirmed', payment: 'paid' }));
  await pg.query(`update orders.orders set paid_at = '2026-12-01T10:00:00Z'`);
  // Rewrite the first two so they are stored last: only the order code can put them back first.
  await pg.query(
    `update orders.orders set delivery_slot = delivery_slot where order_code = any($1)`,
    [all.slice(0, 2)],
  );

  const first = await repository.deliveriesForAdmin({ view: 'open', limit: 2, offset: 0 });
  const second = await repository.deliveriesForAdmin({ view: 'open', limit: 2, offset: 2 });
  const last = await repository.deliveriesForAdmin({ view: 'open', limit: 2, offset: 4 });
  const exact = await repository.deliveriesForAdmin({ view: 'open', limit: 5, offset: 0 });

  assert.deepEqual([...codes(first), ...codes(second), ...codes(last)], [...all].sort());
  assert.equal(first.hasMore, true);
  assert.equal(second.hasMore, true);
  assert.equal(last.hasMore, false);
  assert.equal(exact.hasMore, false);
});
