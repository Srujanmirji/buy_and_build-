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
 * A checkout retried after a dropped connection, against real Postgres.
 *
 * The web and the app both rely on this: they send the same Idempotency-Key
 * for the same request, and expect the order already placed back rather than
 * a second one.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string) => (await pg.query<{ id: string }>(sql)).rows[0]!.id;
  const user = (phone: string) =>
    one(`insert into identity.users (phone) values ('${phone}') returning id`);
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

  const service = new OrdersService(new OrdersRepository(db as never));
  const count = async () =>
    Number((await pg.query<{ n: string }>(`select count(*) as n from orders.orders`)).rows[0]!.n);
  const request = {
    items: [{ offerId, quantity: 5 }],
    deliveryName: 'Asha Rao',
    deliveryPhone: '9800000001',
    deliveryPincode: '580020',
    deliveryAddress: 'Plot 4, Vidyanagar, Dharwad',
    deliverySlot: 'Tomorrow 9am-12pm',
  };
  return { service, count, request, user };
}

test('the same key twice gets the first order back, not a second one', async () => {
  const { service, count, request, user } = await setup();
  const buyer = await user('+919800000001');

  const first = await service.place(request, buyer, 'retry-key-0001');
  const again = await service.place(request, buyer, 'retry-key-0001');

  assert.equal(again.orderCode, first.orderCode);
  assert.equal(await count(), 1);
});

test('two requests with the same key at the same moment both get the one order, not an error', async () => {
  // A retry fired while the first request is still in flight: both miss the
  // lookup, and the second insert meets the unique index.
  const { service, count, request, user } = await setup();
  const buyer = await user('+919800000001');

  const [first, second] = await Promise.all([
    service.place(request, buyer, 'race-key-0001'),
    service.place(request, buyer, 'race-key-0001'),
  ]);

  assert.equal(second.orderCode, first.orderCode);
  assert.equal(await count(), 1);
});

test('a key is scoped to the buyer who sent it', async () => {
  // Otherwise one account could read another's order by guessing its key.
  const { service, count, request, user } = await setup();
  const asha = await user('+919800000001');
  const ravi = await user('+919800000002');

  const hers = await service.place(request, asha, 'shared-key-0001');
  const his = await service.place(request, ravi, 'shared-key-0001');

  assert.notEqual(his.orderCode, hers.orderCode);
  assert.equal(await count(), 2);
});

test('without a key, each attempt is a new order', async () => {
  const { service, count, request, user } = await setup();
  const buyer = await user('+919800000001');

  await service.place(request, buyer);
  await service.place(request, buyer);

  assert.equal(await count(), 2);
});
