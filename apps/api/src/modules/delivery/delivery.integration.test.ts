import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { DeliveryRepository } from './delivery.repository.js';
import { DeliveryService } from './delivery.service.js';

/**
 * What a driver's work list gives away, against real Postgres.
 *
 * A buyer's name, phone and address are for the driver carrying their goods,
 * not for every driver browsing work they have not taken.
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
  const driverA = await one(
    `insert into identity.users (phone, role) values ('+919800000003', 'driver') returning id`,
  );
  const driverB = await one(
    `insert into identity.users (phone, role) values ('+919800000004', 'driver') returning id`,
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

  /** `count` paid, confirmed, untaken orders, paid one minute apart from `minutesAgo`. */
  const placePaidOrders = (first: number, count: number, minutesAgo: number) =>
    pg.query(
      `insert into orders.orders
         (order_code, user_id, seller_id, status, payment_status, gateway_payment_id, paid_at,
          delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
          subtotal_paise, gst_paise, delivery_paise, total_paise)
       select 'BNB-2026-' || lpad(n::text, 6, '0'), $1, $2, 'confirmed', 'paid', 'pay_' || n,
              now() - make_interval(mins => $3 - (n - $4)),
              'Anand Kulkarni', '${BUYER_PHONE}', '580021', '3rd Cross, Vidyanagar', 'Tomorrow morning',
              3800000, 1064000, 25000, 4889000
       from generate_series($4::int, $4::int + $5::int - 1) as n`,
      [buyer, seller, minutesAgo, first, count],
    );

  const repository = new DeliveryRepository(db as never);
  const service = new DeliveryService(repository, {
    holdDays: async () => 3,
  });
  const driver = (id: string) => ({ id, role: 'driver', staffRoles: [] });

  return { pg, repository, service, placePaidOrders, a: driver(driverA), b: driver(driverB) };
}

test('work nobody has taken shows where and when, not who the buyer is', async () => {
  const { service, placePaidOrders, a } = await setup();
  await placePaidOrders(1, 1, 60);

  const work = await service.myWork(a);

  assert.deepEqual(work, [
    {
      orderCode: 'BNB-2026-000001',
      status: 'confirmed',
      sellerName: 'Dharwad Traders',
      deliveryName: null,
      deliveryPhone: null,
      deliveryAddress: null,
      deliveryPincode: '580021',
      deliverySlot: 'Tomorrow morning',
      totalPaise: 4_889_000,
      driverId: null,
      dispatchedAt: null,
      deliveredAt: null,
    },
  ]);
  const json = JSON.stringify(work);
  assert.ok(!json.includes(BUYER_PHONE), 'no phone digits anywhere');
  assert.ok(!json.includes('Anand'), 'no name');
  assert.ok(!json.includes('Vidyanagar'), 'no address');
});

test('the driver who takes a job sees who to hand it to; nobody else does', async () => {
  const { service, placePaidOrders, a, b } = await setup();
  await placePaidOrders(1, 2, 60);

  await service.dispatch(a, 'BNB-2026-000001');

  const work = await service.myWork(a);
  // Sent as JSON, so it must serialise: a bigint total would fail the request.
  assert.doesNotThrow(() => JSON.stringify(work));
  const mine = work.find((job) => job.orderCode === 'BNB-2026-000001');
  assert.equal(mine?.totalPaise, 4_889_000);
  assert.equal(mine?.deliveryName, 'Anand Kulkarni');
  assert.equal(mine?.deliveryPhone, BUYER_PHONE);
  assert.equal(mine?.deliveryAddress, '3rd Cross, Vidyanagar');
  assert.equal(mine?.status, 'dispatched');

  const theirs = await service.myWork(b);
  assert.deepEqual(
    theirs.map((job) => job.orderCode),
    ['BNB-2026-000002'],
    "another driver's job is not listed",
  );
  assert.ok(!JSON.stringify(theirs).includes(BUYER_PHONE));
});

test('a long queue of open work never hides a job the driver is carrying', async () => {
  const { service, placePaidOrders, a } = await setup();
  // Inserted newest-paid first, so only an explicit order puts the oldest first.
  await placePaidOrders(101, 20, 30);
  await placePaidOrders(1, 100, 600);
  // The driver's own job was paid most recently, so it would sort last.
  await placePaidOrders(500, 1, 1);
  await service.dispatch(a, 'BNB-2026-000500');

  const work = await service.myWork(a);

  assert.equal(work[0]?.orderCode, 'BNB-2026-000500', 'own work first');
  assert.equal(work[0]?.deliveryPhone, BUYER_PHONE);
  const open = work.slice(1);
  assert.equal(open.length, 100, 'at most 100 open jobs');
  // The oldest paid have waited longest, so they are the ones shown.
  assert.deepEqual(
    open.map((job) => job.orderCode),
    Array.from({ length: 100 }, (_, i) => `BNB-2026-${String(i + 1).padStart(6, '0')}`),
  );
  assert.ok(open.every((job) => job.driverId === null && job.deliveryPhone === null));
});

test('only paid work that still has to move is listed', async () => {
  const { pg, service, placePaidOrders, a } = await setup();
  await placePaidOrders(1, 6, 60);
  await service.dispatch(a, 'BNB-2026-000005');
  await service.dispatch(a, 'BNB-2026-000006');
  await pg.query(
    `update orders.orders set payment_status = 'pending' where order_code = 'BNB-2026-000002'`,
  );
  await pg.query(
    `update orders.orders set status = 'cancelled' where order_code = 'BNB-2026-000003'`,
  );
  await pg.query(
    `update orders.orders set payment_status = 'refunded' where order_code = 'BNB-2026-000004'`,
  );
  // The driver's own jobs: one already handed over, one refunded on the way.
  await pg.query(
    `update orders.orders set status = 'delivered', delivered_at = now() where order_code = 'BNB-2026-000005'`,
  );
  await pg.query(
    `update orders.orders set payment_status = 'refunded' where order_code = 'BNB-2026-000006'`,
  );

  const work = await service.myWork(a);

  assert.deepEqual(
    work.map((job) => job.orderCode),
    ['BNB-2026-000001'],
  );
});

/**
 * Guessing the customer's code.
 *
 * Six digits is a million codes, and the code is what says the customer had
 * the goods in their hands. Without a count, the only limit on guessing was
 * the per-IP request limit.
 */
async function takenJob() {
  const ctx = await setup();
  await ctx.placePaidOrders(1, 2, 60);
  await ctx.service.dispatch(ctx.a, 'BNB-2026-000001');
  await ctx.service.dispatch(ctx.a, 'BNB-2026-000002');
  const codeOf = async (orderCode: string) =>
    (
      await ctx.pg.query<{ delivery_code: string }>(
        'select delivery_code from orders.orders where order_code = $1',
        [orderCode],
      )
    ).rows[0]!.delivery_code;
  const right = await codeOf('BNB-2026-000001');
  const wrong = right === '111111' ? '222222' : '111111';
  const order = async (orderCode = 'BNB-2026-000001') =>
    (
      await ctx.pg.query<{ status: string; delivery_code_attempts: number }>(
        'select status, delivery_code_attempts from orders.orders where order_code = $1',
        [orderCode],
      )
    ).rows[0]!;
  const tryCode = (deliveryCode: string, who = ctx.a, orderCode = 'BNB-2026-000001') =>
    ctx.service.deliver(who, orderCode, { deliveryCode });
  return { ...ctx, right, wrong, codeOf, order, tryCode };
}

test('five wrong codes lock the order, so a sixth try fails even with the right code', async () => {
  const { right, wrong, order, tryCode } = await takenJob();

  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(() => tryCode(wrong), { statusCode: 400, code: 'DELIVERY_CODE_WRONG' });
  }
  await assert.rejects(() => tryCode(right), {
    statusCode: 429,
    code: 'DELIVERY_CODE_LOCKED',
    retryAfterSeconds: 3600,
  });

  assert.equal((await order()).status, 'dispatched');
});

test('after the hour, each further wrong code locks it again', async () => {
  const { pg, right, wrong, tryCode } = await takenJob();
  for (let i = 0; i < 5; i += 1) await assert.rejects(() => tryCode(wrong));
  await pg.query(
    `update orders.orders set delivery_code_locked_until = now() - interval '1 second'
     where order_code = 'BNB-2026-000001'`,
  );

  await assert.rejects(() => tryCode(wrong), { code: 'DELIVERY_CODE_WRONG' });
  await assert.rejects(() => tryCode(right), { statusCode: 429, code: 'DELIVERY_CODE_LOCKED' });
});

test('the lock lifts after an hour', async () => {
  const { pg, right, wrong, order, tryCode } = await takenJob();
  for (let i = 0; i < 5; i += 1) await assert.rejects(() => tryCode(wrong));

  await pg.query(
    `update orders.orders set delivery_code_locked_until = now() - interval '1 second'
     where order_code = 'BNB-2026-000001'`,
  );
  await tryCode(right);

  assert.equal((await order()).status, 'delivered');
});

test('a right code is not counted as a try, and clears the wrong ones before it', async () => {
  const { right, wrong, order, tryCode } = await takenJob();

  for (let i = 0; i < 4; i += 1) await assert.rejects(() => tryCode(wrong));
  await tryCode(right);

  assert.deepEqual(await order(), { status: 'delivered', delivery_code_attempts: 0 });
});

test('a refusal that is not a wrong code is not counted as a try', async () => {
  const { placePaidOrders, right, wrong, order, tryCode, b } = await takenJob();
  await placePaidOrders(3, 1, 30);

  // Another driver's job is refused before any code is compared, so the
  // answer is the same whether his guess was right or wrong.
  for (const code of [wrong, right, wrong, right, wrong, right]) {
    await assert.rejects(() => tryCode(code, b), { statusCode: 409, code: 'NOT_YOURS' });
  }
  // Not collected yet.
  await assert.rejects(() => tryCode(right, undefined, 'BNB-2026-000003'), {
    statusCode: 409,
    code: 'NOT_DISPATCHED',
  });

  assert.equal((await order()).delivery_code_attempts, 0);
  assert.equal((await order('BNB-2026-000003')).delivery_code_attempts, 0);
  await tryCode(right);
  assert.equal((await order()).status, 'delivered');
});

test('refunded in full while out: whoever holds it is told not to hand it over', async () => {
  // A full refund cancels the order in the same write, so it is no longer
  // "dispatched"; the holder must not be sent back to collect goods they have.
  const { pg, right, order, tryCode, b } = await takenJob();
  await pg.query(
    `update orders.orders set payment_status = 'refunded', status = 'cancelled' where order_code = 'BNB-2026-000001'`,
  );

  await assert.rejects(() => tryCode(right), { statusCode: 409, code: 'ORDER_NOT_PAID' });
  await assert.rejects(() => tryCode(right, b), { statusCode: 409, code: 'NOT_DISPATCHED' });
  assert.deepEqual(await order(), { status: 'cancelled', delivery_code_attempts: 0 });
});

test("one order's lock does not touch another's", async () => {
  const { codeOf, wrong, order, tryCode } = await takenJob();
  for (let i = 0; i < 5; i += 1) await assert.rejects(() => tryCode(wrong));

  const other = await codeOf('BNB-2026-000002');
  await tryCode(other, undefined, 'BNB-2026-000002');

  assert.equal((await order('BNB-2026-000002')).status, 'delivered');
  assert.equal((await order()).status, 'dispatched');
});

test('an order refunded on its way cannot be marked delivered', async () => {
  // Delivering it would start the seller's payout clock for money the buyer
  // already has back. Refunds before #174 left orders like this dispatched.
  const { pg, right, order, tryCode, b } = await takenJob();
  await pg.query(
    `update orders.orders set payment_status = 'refunded' where order_code = 'BNB-2026-000001'`,
  );

  await assert.rejects(() => tryCode(right), { statusCode: 409, code: 'ORDER_NOT_PAID' });
  // Another driver learns nothing about the order, not even that it was refunded.
  await assert.rejects(() => tryCode(right, b), { statusCode: 409, code: 'NOT_YOURS' });

  const after = await pg.query<{ payout_release_at: string | null }>(
    `select payout_release_at from orders.orders where order_code = 'BNB-2026-000001'`,
  );
  assert.equal((await order()).status, 'dispatched');
  assert.equal(after.rows[0]?.payout_release_at, null);
});

test('a refund landing mid-delivery still stops the payout clock', async () => {
  // The service checks payment first; this is the guard behind it, for a
  // refund that lands between that check and the write.
  const { pg, repository, a, order } = await takenJob();
  await pg.query(
    `update orders.orders set payment_status = 'refunded' where order_code = 'BNB-2026-000001'`,
  );

  assert.equal(await repository.deliver('BNB-2026-000001', a.id, 'otp', 3), null);

  const after = await pg.query<{ payout_release_at: string | null }>(
    `select payout_release_at from orders.orders where order_code = 'BNB-2026-000001'`,
  );
  assert.equal((await order()).status, 'dispatched');
  assert.equal(after.rows[0]?.payout_release_at, null);
});

// Not tested here: a burst of guesses sent at once. PGlite runs one
// connection, so requests cannot overlap; the row lock in tryDeliveryCode
// (SELECT ... FOR UPDATE in one transaction) is what serialises them.
