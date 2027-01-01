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

  -- A seller who serves 580020, for e2e/enquiries.spec.ts. It sells a product
  -- of its own, so the platform's cement in e2e/checkout.spec.ts stays the
  -- only offer on that one. Not onboarded, so the test signs it in like a new
  -- person (session.ts). Its number is its own: each spec signs in a number no
  -- other spec uses, since a number another spec has onboarded skips onboarding.
  insert into catalogue.categories (slug, name) values ('steel', 'Steel') on conflict do nothing;
  insert into catalogue.brands (slug, name) values ('e2e_steel', 'E2E Steel') on conflict do nothing;
  with seller_user as (
    insert into identity.users (phone) values ('+919800000601') returning id
  ), application as (
    insert into identity.seller_applications (user_id, reference_number, status, submitted_at, reviewed_at)
      select id, 'BNB-SELLER-E2E', 'approved', now(), now() from seller_user
      returning id, user_id
  ), seller as (
    insert into identity.sellers (user_id, application_id, business_name, commission_bp)
      select user_id, id, 'Dharwad Steel Depot', 500 from application
      returning id
  ), served as (
    insert into identity.seller_pincodes (seller_id, pincode) select id, '580020' from seller
  ), sku as (
    insert into catalogue.skus (sku_code, name, category, brand, unit, gst_rate_bp, specification)
      values ('TMT-E2E', 'Fe 500D TMT Bar', 'steel', 'e2e_steel', 'kg', 1800, '12 mm')
      returning id
  )
  insert into catalogue.offers (sku_id, seller_id, price_paise, mrp_paise, stock_qty, min_order_qty)
    select sku.id, seller.id, 6500, 7000, 5000, 1 from sku, seller;

  -- For e2e/enquiry-list.spec.ts: a shop with two products of its own, on a
  -- pincode of its own, so the seller above keeps exactly the one enquiry
  -- e2e/enquiries.spec.ts expects.
  insert into geo.pincodes (pincode, district, state, latitude, longitude, is_deliverable)
    values ('580021', 'DHARWAD', 'KARNATAKA', 15.3600, 75.1300, true);
  insert into catalogue.categories (slug, name) values ('sand', 'Sand') on conflict do nothing;
  insert into catalogue.brands (slug, name) values ('e2e_sand', 'E2E Sand') on conflict do nothing;
  with seller_user as (
    insert into identity.users (phone) values ('+919800000602') returning id
  ), application as (
    insert into identity.seller_applications (user_id, reference_number, status, submitted_at, reviewed_at)
      select id, 'BNB-SELLER-E2E-LIST', 'approved', now(), now() from seller_user
      returning id, user_id
  ), seller as (
    insert into identity.sellers (user_id, application_id, business_name, commission_bp)
      select user_id, id, 'Unkal Sand Supply', 500 from application
      returning id
  ), served as (
    insert into identity.seller_pincodes (seller_id, pincode) select id, '580021' from seller
  ), sku as (
    insert into catalogue.skus (sku_code, name, category, brand, unit, gst_rate_bp, specification)
      values ('SAND-E2E', 'River Sand', 'sand', 'e2e_sand', 'ton', 500, 'Washed'),
             ('MSAND-E2E', 'M Sand', 'sand', 'e2e_sand', 'ton', 500, 'Plaster grade')
      returning id
  )
  insert into catalogue.offers (sku_id, seller_id, price_paise, mrp_paise, stock_qty, min_order_qty)
    select sku.id, seller.id, 180000, 200000, 100, 1 from sku, seller;

  with owner as (
    insert into identity.users (phone, full_name) values ('+919800000201', 'Owner Person')
      returning id
  )
  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000901', id, 'rent', 'published', '2 BHK near Vidyanagar',
      'Vidyanagar', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1500000, now()
    from owner;

  -- A second owner and listing, for e2e/launch.spec.ts: a visitor with one
  -- reveal left can open the first number and is refused the second.
  with owner as (
    insert into identity.users (phone, full_name) values ('+919800000202', 'Second Owner')
      returning id
  )
  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000902', id, 'rent', 'published', '3 BHK in Saptapur',
      'Saptapur', 'Dharwad', 'Karnataka', 'apartment', 'owner', 2200000, now()
    from owner;

  -- The admins e2e/launch.spec.ts signs in as. Signed in like any new number,
  -- each still goes through onboarding once; its role is what opens /admin.
  -- The second is for the phone-width spec, since the first is onboarded by then.
  insert into identity.users (phone, role) values
    ('+919800000901', 'admin'),
    ('+919800000903', 'admin'),
    ('+919800000904', 'admin');

  -- For e2e/owner-admin-journeys.spec.ts. One owner with a listing for each
  -- thing the tests do to one, so no test leans on another's leftovers. The
  -- fourth waits for approval; the fifth is live and unreviewed, so it is in the
  -- moderation queue. The third was confirmed 55 days ago, which puts it in the
  -- last week of its 60 and offers "Keep it live".
  insert into identity.users (phone, full_name) values ('+919800000203', 'Journey Owner');

  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000911', id, 'rent', 'published', 'Pause test flat in Navanagar',
      'Navanagar', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1200000, now()
    from identity.users where phone = '+919800000203';

  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000912', id, 'rent', 'published', 'Sold test flat in Keshwapur',
      'Keshwapur', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1200000, now()
    from identity.users where phone = '+919800000203';

  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at, confirmed_at)
    select 'PROP-2026-000913', id, 'rent', 'published', 'Renew test flat in Gokul Road',
      'Gokul Road', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1200000, now(), now() - interval '55 days'
    from identity.users where phone = '+919800000203';

  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000914', id, 'rent', 'pending_review', 'Pending test flat in Unkal',
      'Unkal', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1200000, null
    from identity.users where phone = '+919800000203';

  insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
      locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
    select 'PROP-2026-000915', id, 'rent', 'published', 'Takedown test flat in Vidyagiri',
      'Vidyagiri', 'Hubballi', 'Karnataka', 'apartment', 'owner', 1200000, now()
    from identity.users where phone = '+919800000203';

  -- A builder with one live project, for the enquiry in e2e/reveal.spec.ts.
  insert into identity.users (phone, full_name) values ('+919800000204', 'Seeded Builder');
  insert into estate.builders (slug, name, managed_by_user_id)
    select 'e2e-builders', 'Hubli Homes Builders', id from identity.users where phone = '+919800000204';
  insert into estate.projects (project_code, builder_id, posted_by_user_id, status,
      construction_status, name, locality_public, city, state, published_at)
    select 'PRJ-2026-000901', id, managed_by_user_id, 'published', 'ready', 'Hubli Heights',
      'Vidyanagar', 'Hubballi', 'Karnataka', now()
    from estate.builders where slug = 'e2e-builders';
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
  {
    stdio: 'inherit',
    // Both: the migrate config takes DATABASE_PUBLIC_URL first, and a shell that
    // has it set would otherwise send these migrations to that database.
    env: {
      ...process.env,
      DATABASE_URL: target.toString(),
      DATABASE_PUBLIC_URL: target.toString(),
    },
  },
);
if (migrate.status !== 0) throw new Error('e2e-database: migrations failed');

const db = new pg.Client({ connectionString: target.toString() });
await db.connect();
await db.query(SEED);
await db.end();
