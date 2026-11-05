import assert from 'node:assert/strict';
import test from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { OrdersRepository } from './orders.repository.js';

/**
 * What a buyer can see depends on where they are.
 *
 * The real query against the real migrations, on an in-memory Postgres — no
 * developer database and no server. This is the rule the whole marketplace
 * rests on, and it is one `where` clause: worth a test that would fail loudly
 * if somebody simplified it.
 */
const client = new PGlite({ extensions: { pg_trgm } });
const database = drizzle(client);
await migrate(database, { migrationsFolder: './db/migrations' });
// `cement` is seeded by the migration itself, so the fixture only has to point
// at it — which is the same guarantee production gets.

await client.exec(`
  INSERT INTO identity.users (id, phone, full_name) VALUES
    ('a0000000-0000-0000-0000-000000000001','+919845000011','Dharwad Seller'),
    ('a0000000-0000-0000-0000-000000000002','+919845000012','Bangalore Seller'),
    ('a0000000-0000-0000-0000-000000000003','+919845000013','Suspended Seller'),
    ('a0000000-0000-0000-0000-000000000004','+919845000014','Rateless Seller');

  INSERT INTO identity.seller_applications (id, user_id, reference_number, status, submitted_at) VALUES
    ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','REF-1','approved',now()),
    ('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','REF-2','approved',now()),
    ('b0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003','REF-3','approved',now()),
    ('b0000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000004','REF-4','approved',now());

  INSERT INTO identity.sellers
    (id, user_id, application_id, business_name, status, commission_bp) VALUES
    ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Dharwad Traders','active',250),
    ('c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000002','Bangalore Traders','active',250),
    ('c0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000003','Suspended Traders','suspended',250),
    -- Approved, delivering to Dharwad, priced — and nobody has said what the
    -- platform keeps from him, so he cannot be ordered from.
    ('c0000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000004','Rateless Traders','active',NULL);

  INSERT INTO identity.seller_pincodes (seller_id, pincode) VALUES
    ('c0000000-0000-0000-0000-000000000001','580001'),
    ('c0000000-0000-0000-0000-000000000002','560001'),
    ('c0000000-0000-0000-0000-000000000003','580001'),
    ('c0000000-0000-0000-0000-000000000004','580001');

  -- Brands are a list now, and products reference it. Seed them first or the
  -- foreign key refuses every product below.
  INSERT INTO catalogue.brands (slug, name) VALUES
    ('ultratech', 'UltraTech'), ('jindal', 'Jindal'), ('centuryply', 'CenturyPly'),
    ('asian_paints', 'Asian Paints'), ('polycab', 'Polycab'), ('astral', 'Astral'),
    ('bosch', 'Bosch'), ('nirali', 'Nirali'), ('acc', 'ACC'), ('ambuja', 'Ambuja'),
    ('action_tesa', 'Action TESA'), ('finolex', 'Finolex')
  ON CONFLICT (slug) DO NOTHING;

  INSERT INTO catalogue.skus (id, sku_code, name, category, brand, unit, gst_rate_bp) VALUES
    ('d0000000-0000-0000-0000-000000000001','mat-901','OPC 53 Cement','cement','ultratech','bag',2800);

  INSERT INTO catalogue.offers (sku_id, seller_id, price_paise) VALUES
    ('d0000000-0000-0000-0000-000000000001', NULL, 38000),
    ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001', 36500),
    ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002', 39000),
    ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000003', 30000),
    ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000004', 31000);
`);

// PGlite and node-postgres are different drivers behind the same Drizzle API.
// The repository only ever issues queries, so the cast is safe here and keeps
// the test off a developer database.
const repository = new OrdersRepository(database as unknown as NodePgDatabase);

const sellersVisibleFrom = async (pincode: string | null) =>
  (await repository.listActiveSkus(pincode)).map((row) => row.sellerName ?? 'the platform').sort();

test('a Dharwad buyer sees the Dharwad seller, and never the Bangalore one', async () => {
  assert.deepEqual(await sellersVisibleFrom('580001'), ['Dharwad Traders', 'the platform']);
});

test('a Bangalore buyer sees the other side of the same product', async () => {
  assert.deepEqual(await sellersVisibleFrom('560001'), ['Bangalore Traders', 'the platform']);
});

test('a suspended seller is off every shelf at once', async () => {
  // He registered 580001 and undercuts everybody at ₹300. Suspension is only
  // worth anything if it takes his offers down with him.
  assert.ok(!(await sellersVisibleFrom('580001')).includes('Suspended Traders'));
});

test('a pincode nobody serves is not an error, it is a short shelf', async () => {
  assert.deepEqual(await sellersVisibleFrom('570001'), ['the platform']);
});

test('with no location, only what reaches everywhere', async () => {
  // Showing every seller would advertise cement that cannot be delivered.
  assert.deepEqual(await sellersVisibleFrom(null), ['the platform']);
});

test('a seller nobody has set a rate for is not on the shelf', async () => {
  // He is approved, delivers to 580001 and has priced the cement — and an
  // order naming his offer is refused with SELLER_NOT_READY, because there is
  // no answer to what the platform kept. Showing his price anyway is a shelf
  // label for something checkout will refuse.
  //
  // Found by seeding a real seller against the live database and being told
  // exactly that after adding his cement to a basket.
  assert.ok(!(await sellersVisibleFrom('580001')).includes('Rateless Traders'));
});

test('paging is by product, so a page edge never splits one product\'s offers', async () => {
  // Cement has two offers visible from Dharwad. Paged one product at a time,
  // walking every page must give back exactly the unpaged shelf — a limit on
  // the joined rows would put the second offer on the next page, or drop it.
  const whole = await repository.listActiveSkus('580001');
  const total = await repository.countActiveSkus();
  const walked = [];
  for (let offset = 0; offset < total; offset += 1) {
    const page = await repository.listActiveSkus('580001', { limit: 1, offset });
    assert.equal(new Set(page.map((row) => row.id)).size, 1);
    walked.push(...page);
  }

  assert.equal(total, new Set(whole.map((row) => row.id)).size);
  assert.deepEqual(walked, whole);
});
