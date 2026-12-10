/**
 * Builds the database the end-to-end tests run against (apps/web/e2e).
 *
 *   E2E_DATABASE_URL=postgres://localhost:5432/postgres node scripts/e2e-database.mjs
 *
 * Drops and recreates `bb_e2e` on that server, applies every migration, and
 * seeds the few rows the tests need. Run by apps/web/playwright.config.ts
 * before the API starts. Refuses any host but this machine, because it drops a
 * database.
 */
import { spawnSync } from 'node:child_process';
import pg from 'pg';

/**
 * What the tests read. Numbers start +91980000 and codes end -E2E, so nothing
 * here looks like a real customer or listing.
 */
const SEED = `
  insert into geo.pincodes (pincode, district, state, latitude, longitude, is_deliverable)
    values ('580020', 'DHARWAD', 'KARNATAKA', 15.4589, 75.0078, true);

  insert into catalogue.categories (slug, name) values ('cement', 'Cement') on conflict do nothing;
  insert into catalogue.brands (slug, name) values ('e2e_cement', 'E2E Cement') on conflict do nothing;
  with sku as (
    insert into catalogue.skus (sku_code, name, category, brand, unit, gst_rate_bp, specification)
      values ('CEM-E2E', 'OPC 53 Grade Cement', 'cement', 'e2e_cement', 'bag', 2800, '50 kg bag')
      returning id
  )
  insert into catalogue.offers (sku_id, price_paise, mrp_paise, stock_qty, min_order_qty)
    select id, 40000, 45000, 500, 1 from sku;

  with owner as (
    insert into identity.users (phone, full_name) values ('+919800000201', 'Owner Person')
      returning id
  )
  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000901', id, 'rent', 'published', '2 BHK near Vidyanagar',
      'Vidyanagar', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1500000, now()
    from owner;
`;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const DATABASE = 'bb_e2e';

const admin = new URL(process.env.E2E_DATABASE_URL ?? 'postgres://localhost:5432/postgres');
if (!LOCAL_HOSTS.has(admin.hostname)) {
  throw new Error(
    `e2e-database: refusing ${admin.hostname}; it drops a database, so only this machine.`,
  );
}
const target = new URL(admin);
target.pathname = `/${DATABASE}`;

const server = new pg.Client({ connectionString: admin.toString() });
await server.connect();
await server.query(`drop database if exists ${DATABASE} with (force)`);
await server.query(`create database ${DATABASE}`);
await server.end();

const migrate = spawnSync(
  process.execPath,
  ['../../node_modules/drizzle-kit/bin.cjs', 'migrate', '--config=db/drizzle.config.ts'],
  { stdio: 'inherit', env: { ...process.env, DATABASE_URL: target.toString() } },
);
if (migrate.status !== 0) throw new Error('e2e-database: migrations failed');

const db = new pg.Client({ connectionString: target.toString() });
await db.connect();
await db.query(SEED);
await db.end();
