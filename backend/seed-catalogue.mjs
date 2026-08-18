/**
 * Seeds catalogue.skus from the twelve SKUs the materials page already shows.
 *
 * The fixtures stay where they are for now — this only gives the server its own
 * copy of the prices, which is what lets an order be priced without trusting
 * the browser. Idempotent on sku_code so re-running updates rather than
 * duplicating.
 *
 * GST: the browser applies a flat 18% to everything. That is wrong for cement,
 * which is taxed at 28% in India, so cement rows are seeded at 2800. Confirm
 * the rest with the client before this bills anyone.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const CATEGORY = {
  Cement: 'cement', Steel: 'steel', Plywood: 'plywood', Paints: 'paints',
  Electrical: 'electrical', Plumbing: 'plumbing', Hardware: 'hardware',
  'Kitchen & Bath': 'kitchen_bath',
};
const GST_BP = { cement: 2800 };
const DEFAULT_GST_BP = 1800;

const source = readFileSync(
  new URL('../frontend/src/features/materials/fixtures.ts', import.meta.url), 'utf8');

// The fixtures are a TS literal, not data we can import from here. Pull the
// fields we need rather than adding a build step for a one-off seed.
const skus = [...source.matchAll(/\{\s*id: '(mat-[^']+)'[\s\S]*?\n  \}/g)].map(([block, id]) => {
  const f = (key) => block.match(new RegExp(`${key}: '([^']*)'`))?.[1];
  const n = (key) => Number(block.match(new RegExp(`${key}: (\\d+)`))?.[1]);
  const category = CATEGORY[f('category')];
  return {
    id, category,
    name: f('name'), brand: f('brand'), specification: f('specification') ?? '',
    unit: f('unit'), pricePaise: n('pricePaise'), mrpPaise: n('mrpPaise'),
    minOrderQty: n('minOrderQty') || 1,
    inStock: /inStock: true/.test(block),
    gstRateBp: GST_BP[category] ?? DEFAULT_GST_BP,
  };
});

const bad = skus.filter((s) => !s.category || !s.name || !s.pricePaise || !s.unit);
if (bad.length) {
  console.error(`Refusing to seed: ${bad.length} SKU(s) failed to parse`, bad.map((s) => s.id));
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_PUBLIC_URL ?? process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();

for (const s of skus) {
  await client.query(
    `insert into catalogue.skus
       (sku_code, name, category, brand, specification, price_paise, mrp_paise,
        unit, gst_rate_bp, in_stock, min_order_qty)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     on conflict (sku_code) do update set
       name = excluded.name, category = excluded.category, brand = excluded.brand,
       specification = excluded.specification, price_paise = excluded.price_paise,
       mrp_paise = excluded.mrp_paise, unit = excluded.unit,
       gst_rate_bp = excluded.gst_rate_bp, in_stock = excluded.in_stock,
       min_order_qty = excluded.min_order_qty, updated_at = now()`,
    [s.id, s.name, s.category, s.brand, s.specification, s.pricePaise, s.mrpPaise,
     s.unit, s.gstRateBp, s.inStock, s.minOrderQty],
  );
}

const { rows: [{ count }] } = await client.query('select count(*) from catalogue.skus');
console.log(`seeded ${skus.length} SKUs; catalogue now holds ${count}`);
await client.end();
