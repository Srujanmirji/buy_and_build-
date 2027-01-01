import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { pino } from 'pino';

import { createApp } from '../../app.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrderingRepository } from './ordering.repository.js';
import { OrderingService } from './ordering.service.js';
import { OrdersRepository } from './orders.repository.js';
import { createOrdersRouter } from './orders.routes.js';
import { OrdersService } from './orders.service.js';

/**
 * The head admin's switch and a buyer's order together, against real Postgres:
 * the row the switch writes is the row that lets the order through.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

test('an order is refused until the switch is opened, and again once it is closed', async (t) => {
  const before = { ...process.env };
  t.after(() => {
    process.env = before;
  });
  // Only the database may open it here.
  delete process.env.MATERIALS_ORDERING;
  process.env.CASHFREE_CLIENT_ID = 'test-id';
  process.env.CASHFREE_CLIENT_SECRET = 'test-secret';
  process.env.CASHFREE_ENV = 'sandbox';

  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const buyer = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
  );
  const admin = await one(
    `insert into identity.users (phone) values ('+919800000002') returning id`,
  );
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pg.exec(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(`insert into catalogue.offers (sku_id, price_paise, stock_qty)
    values ('${skuId}', 40000, 40) returning id`);

  const ordering = new OrderingService(new OrderingRepository(db as never));
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(
      new OrdersService(new OrdersRepository(db as never)),
      { requireUser: async () => ({ id: buyer, role: 'buyer', staffRoles: [] }) } as never,
      { categories: async () => [] } as never,
      ordering,
    ),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const place = async (key?: string) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/orders`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer buyer',
        'content-type': 'application/json',
        ...(key && { 'idempotency-key': key }),
      },
      body: JSON.stringify({
        items: [{ offerId, quantity: 5 }],
        deliveryName: 'Asha Rao',
        deliveryPhone: '9800000001',
        deliveryPincode: '580020',
        deliveryAddress: 'Plot 4, Vidyanagar, Dharwad',
        deliverySlot: 'Tomorrow 9am-12pm',
      }),
    });
    const body = (await response.json()) as { code?: string; orderCode?: string };
    return { status: response.status, code: body.code, orderCode: body.orderCode };
  };
  const stored = async () =>
    (
      await pg.query<{ orders: number; is_open: boolean }>(`select
        (select count(*)::int from orders.orders) as orders,
        (select is_open from orders.ordering_settings) as is_open`)
    ).rows[0];

  const refused = { status: 503, code: 'ORDERING_CLOSED', orderCode: undefined };
  assert.deepEqual(await place('first-try-1'), refused);
  assert.deepEqual(await stored(), { orders: 0, is_open: false });

  await ordering.save({ isOpen: true }, admin);
  const first = await place('first-try-1');
  assert.equal(first.status, 201);
  assert.deepEqual(await stored(), { orders: 1, is_open: true });

  await ordering.save({ isOpen: false }, admin);
  assert.deepEqual(await place(), refused);
  assert.deepEqual(await place('second-try-2'), refused);
  // The answer to the first try was lost: the same key still finds its order.
  assert.deepEqual(await place('first-try-1'), first);
  assert.deepEqual(await stored(), { orders: 1, is_open: false });
});
