import assert from 'node:assert/strict';
import test, { after } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';

/**
 * What a buyer can see depends on where they are.
 *
 * The real query against the real migrations, on an in-memory Postgres — no
 * developer database and no server. This is the rule the whole marketplace
 * rests on, and it is one `where` clause: worth a test that would fail loudly
 * if somebody simplified it.
 */
const client = new PGlite({ extensions: { pg_trgm } });
// One database for every test in the file, so it is closed once, after the last of them.
after(() => client.close());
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
  -- An admin disabled his account. His seller row still says active, because
  -- disabling a login is not the same act as suspending a seller.
  INSERT INTO identity.users (id, phone, full_name, disabled_at) VALUES
    ('a0000000-0000-0000-0000-000000000005','+919845000015','Disabled Seller',now());

  INSERT INTO identity.seller_applications (id, user_id, reference_number, status, submitted_at) VALUES
    ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','REF-1','approved',now()),
    ('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','REF-2','approved',now()),
    ('b0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003','REF-3','approved',now()),
    ('b0000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000004','REF-4','approved',now()),
    ('b0000000-0000-0000-0000-000000000005','a0000000-0000-0000-0000-000000000005','REF-5','approved',now());

  INSERT INTO identity.sellers
    (id, user_id, application_id, business_name, status, commission_bp) VALUES
    ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Dharwad Traders','active',250),
    ('c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000002','Bangalore Traders','active',250),
    ('c0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000003','Suspended Traders','suspended',250),
    -- Approved, delivering to Dharwad, priced — and nobody has said what the
    -- platform keeps from him, so he cannot be ordered from.
    ('c0000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000004','Rateless Traders','active',NULL),
    ('c0000000-0000-0000-0000-000000000005','a0000000-0000-0000-0000-000000000005','b0000000-0000-0000-0000-000000000005','Disabled Traders','active',250);

  INSERT INTO identity.seller_pincodes (seller_id, pincode) VALUES
    ('c0000000-0000-0000-0000-000000000001','580001'),
    ('c0000000-0000-0000-0000-000000000002','560001'),
    ('c0000000-0000-0000-0000-000000000003','580001'),
    ('c0000000-0000-0000-0000-000000000004','580001'),
    ('c0000000-0000-0000-0000-000000000005','580001');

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

  INSERT INTO catalogue.offers (id, sku_id, seller_id, price_paise) VALUES
    ('e0000000-0000-0000-0000-000000000005','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000005', 29000);
`);

// PGlite and node-postgres are different drivers behind the same Drizzle API.
// The repository only ever issues queries, so the cast is safe here and keeps
// the test off a developer database.
const repository = new OrdersRepository(database as unknown as NodePgDatabase);

// These tests describe the shelf once buyers can order, when a seller with no
// commission rate is hidden. (Each test file runs in its own process.)
process.env.MATERIALS_ORDERING = 'true';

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

test('a seller whose account an admin disabled is off every shelf too', async () => {
  // Active seller row, a commission rate, delivers to 580001 and the cheapest
  // cement there at ₹290. Disabling his login has to take his offers down,
  // or a seller an admin has thrown off the platform keeps taking orders.
  assert.ok(!(await sellersVisibleFrom('580001')).includes('Disabled Traders'));
});

test('a disabled seller cannot be ordered from, even by an offer id kept in a basket', async () => {
  assert.deepEqual(await repository.findOffersForPricing(['e0000000-0000-0000-0000-000000000005']), []);
  assert.equal(await repository.findSellerTerms('c0000000-0000-0000-0000-000000000005', '580001'), null);
  // The active seller beside him still can, so the rule is about him.
  assert.notEqual(await repository.findSellerTerms('c0000000-0000-0000-0000-000000000001', '580001'), null);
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

test('while ordering is off, a seller with no rate is on the shelf', async () => {
  process.env.MATERIALS_ORDERING = 'false';
  try {
    assert.ok((await sellersVisibleFrom('580001')).includes('Rateless Traders'));
  } finally {
    process.env.MATERIALS_ORDERING = 'true';
  }
});

test('while ordering is off, a price with no seller behind it is shown nowhere', async () => {
  // Nobody would receive an enquiry for it. The migration's own example prices
  // are all like this, so every other product here is one too.
  const service = new OrdersService(repository);
  process.env.MATERIALS_ORDERING = 'false';
  try {
    for (const pincode of [null, '570001']) {
      const where = pincode === null ? {} : { pincode };
      const rows = await repository.listActiveSkus(pincode);
      assert.ok(rows.some((row) => row.skuCode === 'mat-901'), 'the product itself stays');
      assert.ok(rows.every((row) => row.offerId === null && row.pricePaise === null));
      const { items } = await service.catalogue({ ...where, code: 'mat-901' });
      assert.equal(items[0]?.priceRange, null);
      // What the home page asks for, and the price filter.
      for (const filter of [{ inStock: 'true' }, { minPrice: '1' }]) {
        assert.deepEqual(await service.catalogue({ ...where, ...filter }), { items: [], total: 0, cardTotal: 0 });
      }
      const facets = await service.catalogueFacets({ ...where, inStock: 'true' });
      assert.deepEqual([facets.brands, facets.sellers], [[], []]);
      assert.ok(facets.categories.every((category) => category.count === 0));
    }

    // Where a seller does deliver, the range is theirs alone: 28% GST on 310 to 365, not 380.
    const { items } = await service.catalogue({ pincode: '580001', code: 'mat-901' });
    assert.deepEqual(items.map((item) => item.sellerName).sort(), ['Dharwad Traders', 'Rateless Traders']);
    assert.ok((items[0]?.priceRange?.highPaise ?? 0) < 38_000 * 1.28);
  } finally {
    process.env.MATERIALS_ORDERING = 'true';
  }
});

test('paging is by product, so a page edge never splits one product\'s offers', async () => {
  // Cement has two offers visible from Dharwad. Paged one product at a time,
  // walking every page must give back exactly the unpaged shelf — a limit on
  // the joined rows would put the second offer on the next page, or drop it.
  const whole = await repository.listActiveSkus('580001');
  const total = await repository.countActiveSkus();
  const walked = [];
  for (let offset = 0; offset < total; offset += 1) {
    const page = await repository.listActiveSkus('580001', { page: { limit: 1, offset } });
    assert.equal(new Set(page.map((row) => row.id)).size, 1);
    walked.push(...page);
  }

  assert.equal(total, new Set(whole.map((row) => row.id)).size);
  assert.deepEqual(walked, whole);
});

const productIds = (rows: { id: string }[]) => [...new Set(rows.map((row) => row.id))];

test('buyable products come first, whatever the sort', async () => {
  for (const sort of ['relevance', 'price_asc', 'price_desc'] as const) {
    const rows = await repository.listActiveSkus('580001', { sort });
    const firstEnquiry = rows.findIndex((row) => row.offerId === null);
    const lastBuyable = rows.map((row) => row.offerId !== null).lastIndexOf(true);
    assert.ok(firstEnquiry === -1 || lastBuyable < firstEnquiry, sort);
  }
});

test('search reads name, brand, category and code; the total counts only what matches', async () => {
  for (const q of ['OPC 53', 'ultratech', 'Cement', 'mat-901']) {
    const rows = await repository.listActiveSkus('580001', { q });
    assert.ok(rows.some((row) => row.skuCode === 'mat-901'), q);
    assert.equal(await repository.countActiveSkus('580001', { q }), productIds(rows).length, q);
  }
  assert.deepEqual(await repository.listActiveSkus('580001', { q: 'no such thing anywhere' }), []);
  // Every word, in any order and any of those places; one that is nowhere finds nothing.
  for (const q of ['53 ultratech', 'cement OPC  ultratech', 'mat-901, cement']) {
    const rows = await repository.listActiveSkus('580001', { q });
    assert.ok(rows.some((row) => row.skuCode === 'mat-901'), q);
  }
  for (const q of ['ultratech plywood', '%', 'mat_901']) {
    const rows = await repository.listActiveSkus('580001', { q });
    assert.ok(!rows.some((row) => row.skuCode === 'mat-901'), q);
  }
});

test('category and brand narrow to exactly those', async () => {
  const cement = await repository.listActiveSkus(null, { category: 'cement' });
  assert.ok(cement.length > 0 && cement.every((row) => row.category === 'cement'));

  const branded = await repository.listActiveSkus(null, { brands: ['ultratech', 'acc'] });
  assert.ok(branded.length > 0 && branded.every((row) => ['ultratech', 'acc'].includes(row.brand)));
});

test('in stock means a seller who reaches here has it', async () => {
  const rows = await repository.listActiveSkus('580001', { inStock: true });
  assert.deepEqual(productIds(rows), productIds(rows.filter((row) => row.inStock === true)));
  assert.ok(rows.some((row) => row.skuCode === 'mat-901'));
});

test('a product page asks by code, a basket by offer, and gets every offer on it', async () => {
  const byCode = await repository.listActiveSkus('580001', { codes: ['mat-901'] });
  assert.deepEqual(productIds(byCode).length, 1);
  assert.deepEqual(byCode.map((row) => row.sellerName ?? 'the platform').sort(), ['Dharwad Traders', 'the platform']);

  const offerId = byCode.find((row) => row.sellerName === 'Dharwad Traders')?.offerId as string;
  const byOffer = await repository.listActiveSkus('580001', { offerIds: [offerId] });
  assert.deepEqual(productIds(byOffer), productIds(byCode));
});

test('a page of the cheapest cement is the cheapest cement, in order', async () => {
  const rows = await repository.listActiveSkus('580001', { category: 'cement', sort: 'price_asc', page: { limit: 3, offset: 0 } });
  const cheapest = productIds(rows).map((id) => Math.min(...rows.filter((row) => row.id === id && row.pricePaise !== null).map((row) => Number(row.pricePaise))));
  const buyable = cheapest.filter(Number.isFinite);
  assert.deepEqual(buyable, [...buyable].sort((a, b) => a - b));
  assert.ok(productIds(rows).length <= 3);
});

test('without a pincode the categories are still counted: the website’s sitemap lists those with products', async () => {
  const { categories } = await new OrdersService(repository).catalogueFacets({});
  const countOf = (slug: string) => categories.find((category) => category.slug === slug)?.count;

  assert.ok(Number(countOf('cement')) > 0);
  assert.ok(categories.some((category) => category.count === 0));
});
