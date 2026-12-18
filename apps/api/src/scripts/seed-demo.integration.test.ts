import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../modules/notifications/notifications.repository.js';
import { NotificationsService } from '../modules/notifications/notifications.service.js';
import { MaterialEnquiriesService } from '../modules/orders/material-enquiries.service.js';
import { OrdersRepository } from '../modules/orders/orders.repository.js';
import { OrdersService } from '../modules/orders/orders.service.js';
import { closeAfterEach } from '../platform/database/test-databases.js';
import { removeDemo } from './remove-demo.js';
import { parseArea, seedDemo } from './seed-demo.js';

/**
 * The dummy catalogue for showing the site: loaded once, every product out of
 * stock and every category filled, and taken off again leaving real rows alone.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();
const HERE = '580020';

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into geo.pincodes (pincode, district, state) values
    ('580020', 'DHARWAD', 'KARNATAKA'), ('580001', 'DHARWAD', 'KARNATAKA'), ('590001', 'BELAGAVI', 'KARNATAKA')`);

  // One real seller with one real product, which must survive.
  const one = async (sql: string, params: unknown[] = []) => (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;
  await pg.exec(`insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`);
  const realUser = await one(`insert into identity.users (phone) values ('+919800000777') returning id`);
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'BNB-SELLER-REAL') returning id`,
    [realUser],
  );
  const realSeller = await one(
    `insert into identity.sellers (user_id, application_id, business_name, commission_bp) values ($1, $2, 'Real Traders', 250) returning id`,
    [realUser, application],
  );
  await pg.query(`insert into identity.seller_pincodes (seller_id, pincode) values ($1, $2)`, [realSeller, HERE]);
  const realSku = await one(
    `insert into catalogue.skus (sku_code, name, brand, category, unit) values ('REAL-1', 'Real Cement', 'acme', 'cement', 'bag') returning id`,
  );
  await pg.query(`insert into catalogue.offers (sku_id, seller_id, price_paise) values ($1, $2, 40000)`, [realSku, realSeller]);

  const repository = new OrdersRepository(db as never);
  return {
    pg,
    db,
    orders: new OrdersService(repository),
    enquiries: new MaterialEnquiriesService(repository, new NotificationsService(new NotificationsRepository())),
    buyer: await one(`insert into identity.users (phone) values ('+919800000778') returning id`),
  };
}

test('without --yes nothing is added; with it, every category is filled and nothing can be bought', async () => {
  const { pg, db, orders } = await setup();

  const plan = await seedDemo(db as never, {}, { commit: false });
  assert.deepEqual(plan.pincodes, ['580001', '580020']);
  assert.equal(plan.products, 134);
  assert.equal((await orders.catalogue({ pincode: HERE })).items.length, 1);

  await seedDemo(db as never, {}, { commit: true });

  const facets = await orders.catalogueFacets({ pincode: HERE });
  assert.equal(facets.categories.length, 22);
  // Every category and sub-category has something in it, but no category stops at its real product alone.
  assert.deepEqual(facets.categories.filter((category) => category.count === 0).map((category) => category.slug), []);
  assert.deepEqual(
    facets.categories.flatMap((category) => (category.subcategories ?? []).filter((sub) => sub.count === 0).map((sub) => sub.slug)),
    [],
  );
  assert.equal(facets.sellers.filter((seller) => seller.name.endsWith('(Demo)')).length, 8);

  // Out of stock everywhere: ticking "in stock only" leaves the real product alone.
  const stocked = await orders.catalogue({ pincode: HERE, inStock: 'true' });
  assert.deepEqual([...new Set(stocked.items.map((item) => item.skuCode))], ['REAL-1']);

  // Nobody can sign in as a dummy seller: their numbers are not Indian mobiles.
  const phones = (
    await pg.query<{ phone: string }>(`select phone from identity.users where phone like '+9150000000%' order by phone`)
  ).rows.map((row) => row.phone);
  assert.equal(phones.length, 8);
  assert.ok(phones.every((phone) => !/^\+91[6-9]/.test(phone)));

  // A second load is refused rather than doubled.
  await assert.rejects(seedDemo(db as never, {}, { commit: true }), /already loaded/);
});

test('remove-demo takes off exactly the dummy rows, enquiries to them included, and nothing real', async () => {
  const { db, orders, enquiries, buyer } = await setup();
  await seedDemo(db as never, { pincodes: [HERE] }, { commit: true });

  const demoSeller = (await orders.catalogueFacets({ pincode: HERE })).sellers.find((seller) => seller.name.endsWith('(Demo)'))!;
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [demoSeller.id] });

  const dry = await removeDemo(db as never, { commit: false });
  assert.deepEqual(dry, { products: 134, offers: dry.offers, sellers: 8, enquiries: 1 });
  assert.ok(dry.offers > 268);
  assert.equal((await orders.catalogue({ pincode: HERE })).cardTotal, 135);

  await removeDemo(db as never, { commit: true });

  const after = await orders.catalogue({ pincode: HERE });
  assert.deepEqual(after.items.map((item) => item.skuCode), ['REAL-1']);
  const facets = await orders.catalogueFacets({ pincode: HERE });
  assert.deepEqual(facets.sellers.map((seller) => seller.name), ['Real Traders']);
  assert.deepEqual(await removeDemo(db as never, { commit: false }), { products: 0, offers: 0, sellers: 0, enquiries: 0 });
  // And it can be loaded again after.
  await seedDemo(db as never, { district: 'belagavi' }, { commit: true });
});

test('the area comes from --pincodes or --district', () => {
  assert.deepEqual(parseArea(['node', 'x', '--pincodes=580020, 580001']), { pincodes: ['580020', '580001'] });
  assert.deepEqual(parseArea(['node', 'x', '--district=BELAGAVI', '--yes']), { district: 'BELAGAVI' });
  assert.deepEqual(parseArea(['node', 'x']), {});
});
