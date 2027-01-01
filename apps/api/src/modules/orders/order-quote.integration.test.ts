import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { pino } from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from './orders.repository.js';
import { createOrdersRouter } from './orders.routes.js';
import { OrdersService } from './orders.service.js';

/** Ordering is open: ordering-switch.routes.test.ts covers it closed. */
const OPEN = { isOpen: async () => true };

/**
 * POST /v1/orders/quote over HTTP, against real Postgres: who may ask, what a
 * bad request gets back, and that asking changes nothing.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup(t: TestContext) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const buyer = await one(
    `insert into identity.users (phone) values ('+919800000001') returning id`,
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

  // A bearer token stands in for a session: present is the buyer, absent is nobody.
  const identity = {
    async requireUser(token: string | undefined) {
      if (token !== 'buyer') throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
      return { id: buyer };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(
      new OrdersService(new OrdersRepository(db as never)),
      identity as never,
      { categories: async () => [] } as never,
    OPEN,
    ),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const quote = (
    body: unknown,
    headers: Record<string, string> = { authorization: 'Bearer buyer' },
  ) =>
    fetch(`http://127.0.0.1:${address.port}/v1/orders/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const snapshot = async () =>
    (
      await pg.query(`select
        (select count(*) from orders.orders) as orders,
        (select count(*) from orders.order_items) as items,
        (select stock_qty from catalogue.offers where id = '${offerId}') as stock`)
    ).rows[0];

  return {
    quote,
    snapshot,
    basket: { items: [{ offerId, quantity: 5 }], deliveryPincode: '580020' },
  };
}

test('a signed-in buyer gets the price, and nothing is written', async (t) => {
  const { quote, snapshot, basket } = await setup(t);
  const before = await snapshot();

  const response = await quote(basket, {
    authorization: 'Bearer buyer',
    'idempotency-key': 'checkout-key-0001',
  });

  assert.equal(response.status, 200);
  // ₹2,000 at the SKU's default 18% GST; platform stock with no rate delivers free at ₹1,999.
  assert.deepEqual(await response.json(), {
    sellerName: null,
    subtotalPaise: 200000,
    gstPaise: 36000,
    deliveryPaise: 0,
    totalPaise: 236000,
  });
  assert.deepEqual(await snapshot(), before);
});

test('signed out is told to sign in', async (t) => {
  const { quote, basket } = await setup(t);

  const response = await quote(basket, {});

  assert.equal(response.status, 401);
});

test('a missing or short pincode, or a quantity of 0, is a bad request', async (t) => {
  const { quote, basket } = await setup(t);
  const bodies = [
    { items: basket.items },
    { ...basket, deliveryPincode: '58002' },
    { ...basket, items: [{ ...basket.items[0], quantity: 0 }] },
  ];

  for (const body of bodies) {
    const response = await quote(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(((await response.json()) as { code: string }).code, 'INVALID_REQUEST_BODY');
  }
});

test('a refusal comes back as the order’s own 409', async (t) => {
  const { quote, basket } = await setup(t);

  const response = await quote({ ...basket, items: [{ ...basket.items[0], quantity: 41 }] });

  assert.equal(response.status, 409);
  assert.equal(((await response.json()) as { code: string }).code, 'NOT_ENOUGH_STOCK');
});
