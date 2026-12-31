import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { buildApp, firstValue, seed } from '../test-support/whole-app.js';
import { hashSessionToken } from './identity/identity.service.js';

/**
 * N+1 guard for the hot lists, and the pages that hold lists. Each route is asked for 2
 * rows and for 15, and must send the database the same number of statements both times. The
 * row count is asserted too, or a filter that matched nothing would pass.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');

const FEW = 2;
const MANY = 15;

/** Rows only that size's request can match, told apart by city, name or whose list it is. */
async function seedSize(pg: PGlite, n: number) {
  const tag = `n${n}`;
  await pg.query(`insert into geo.pincodes (pincode, district, state, latitude, longitude, localities)
    values ('999999', 'Nowhere', 'Karnataka', 15, 75, '{Centre}') on conflict do nothing`);
  await pg.query(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title, locality_public,
       city, state, pincode, property_type, bedrooms, relationship, monthly_rent_paise, published_at)
     select 'PROP-2026-' || lpad(($1 * 1000 + i)::text, 6, '0'), u.id, 'rent', 'published', 'Flat ' || i, 'Centre',
       $2, 'Karnataka', '999999', 'apartment', 2, 'owner', 1500000, now()
     from generate_series(1, $1::int) i, identity.users u where u.full_name = 'Person owner'`,
    [n, tag],
  );
  // One checked by a moderator, which is what opens the requirements board to an owner.
  await pg.query(`update estate.listings set reviewed_at = now() where listing_code = 'PROP-2026-' || lpad(($1 * 1000 + 1)::text, 6, '0')`, [n]);
  await pg.query(
    `insert into trades.providers (listing_code, posted_by_user_id, status, business_name, category,
       locality, city, pincode, published_at)
     select 'SRV-2026-' || lpad(($1 * 1000 + i)::text, 6, '0'), u.id, 'published', 'Plumber ' || i, 'plumbers',
       'Centre', $2, '999999', now()
     from generate_series(1, $1::int) i, identity.users u where u.full_name = 'Person provider'`,
    [n, tag],
  );
  await pg.query(
    `with s as (
       insert into catalogue.skus (sku_code, name, category, brand, unit)
       select 'SKU-' || $2 || '-' || i, 'Cement ' || $2 || ' ' || i,
         (select slug from catalogue.categories limit 1), 'auditbrand', 'bag'
       from generate_series(1, $1::int) i returning id)
     insert into catalogue.offers (sku_id, price_paise) select id, 40000 from s`,
    [n, tag],
  );
  // A different buyer per requirement, each sharing their number with a lister who has
  // already responded: the case where the page has a phone number to fetch for every row.
  await pg.query(
    `with buyers as (
       insert into identity.users (phone, full_name)
       select '+9170' || lpad(($1 * 1000 + i)::text, 8, '0'), 'Buyer ' || $2 || ' ' || i
       from generate_series(1, $1::int) i returning id),
     asked as (
       insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       select id, 'rent', array['apartment'], $2, 'share_phone' from buyers returning id)
     insert into estate.requirement_responses (requirement_id, responder_user_id, message, created_at)
     select asked.id, u.id, 'I have one', '2026-01-01'
     from asked, identity.users u where u.full_name = 'Person owner'`,
    [n, tag],
  );
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
    [`+9171000000${n}`, `Saver ${tag}`],
  );
  await pg.query(
    `insert into identity.sessions (user_id, token_hash, expires_at) values ($1, $2, '2099-01-01')`,
    [rows[0]!.id, hashSessionToken(`token-saver-${tag}`)],
  );
  await pg.query(
    `insert into support.tickets (ticket_code, user_id, name, email, category, message)
     select 'TKT-' || $3 || '-' || i, $1, 'Saver', 'saver@example.test', 'General Query', 'Please help me with this.'
     from generate_series(1, $2::int) i`,
    [rows[0]!.id, n, tag],
  );
  // The saver also answered n buyers, and each answered back.
  await pg.query(
    `insert into estate.requirement_responses (requirement_id, responder_user_id, message, replied_at)
     select id, $1, 'I have one', now() from estate.buyer_requirements where city = $2`,
    [rows[0]!.id, tag],
  );
  // One send to two shops per product.
  await pg.query(
    `insert into orders.material_enquiries (user_id, seller_id, sku_code, pincode, created_at)
     select $1, s.id, 'SKU-' || $3 || '-' || i, '999999', now() - make_interval(secs => i)
     from generate_series(1, $2::int) i, identity.sellers s`,
    [rows[0]!.id, n, tag],
  );
  await pg.query(
    `insert into estate.shortlisted_listings (user_id, listing_id)
     select $1, id from estate.listings where city = $2`,
    [rows[0]!.id, tag],
  );
}

/**
 * The signed-in pages of one person with `n` of everything: homes, businesses and projects
 * of their own, `n` people asking about the homes, and the service work those people sent.
 */
async function seedLister(pg: PGlite, n: number) {
  const tag = `n${n}`;
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
    [`+9172000000${n}`, `Lister ${tag}`],
  );
  const lister = rows[0]!.id;
  await pg.query(
    `insert into identity.sessions (user_id, token_hash, expires_at) values ($1, $2, '2099-01-01')`,
    [lister, hashSessionToken(`token-lister-${tag}`)],
  );
  await pg.query(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title, locality_public,
       city, state, pincode, property_type, bedrooms, relationship, monthly_rent_paise, published_at)
     select 'PROP-2026-' || lpad(($2 * 1000 + 500 + i)::text, 6, '0'), $1, 'rent', 'published', 'Home ' || i, 'Centre',
       'mine-' || $3, 'Karnataka', '999999', 'apartment', 2, 'owner', 1500000, now()
     from generate_series(1, $2::int) i`,
    [lister, n, tag],
  );
  const listingCode = `'PROP-2026-' || lpad((${n * 1000 + 500} + i)::text, 6, '0')`;
  await pg.query(
    `insert into reveals.contact_reveals (user_id, subject_type, subject_code, subject_name, phone, shared_with_owner)
     select u.id, 'listing', ${listingCode}, 'Home', '+919000000000', true
     from generate_series(1, ${n}) i join identity.users u on u.full_name = 'Buyer ${tag} ' || i`,
  );
  await pg.query(
    `insert into reveals.enquiries (user_id, subject_type, subject_code, message)
     select u.id, 'listing', ${listingCode}, 'Is this still available?'
     from generate_series(1, ${n}) i join identity.users u on u.full_name = 'Buyer ${tag} ' || i`,
  );
  await pg.query(
    `insert into notifications.notifications (user_id, kind, title, body)
     select $1, 'service_update', 'Notice ' || i, 'Body' from generate_series(1, $2::int) i`,
    [lister, n],
  );
  await pg.query(
    `insert into estate.saved_searches (user_id, label, url, api_query)
     select $1, 'Search ' || i, '/properties/search?city=' || i, '{}' from generate_series(1, $2::int) i`,
    [lister, n],
  );
  await pg.query(
    `with b as (
       insert into estate.builders (slug, name, managed_by_user_id) values ('builder-' || $3, 'Builders', $1)
       returning id)
     insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       name, locality_public, city, state, published_at)
     select 'PRJ-2026-' || lpad(($2 * 1000 + i)::text, 6, '0'), b.id, $1, 'draft', 'under_construction',
       'Towers ' || i, 'Centre', 'mine-' || $3, 'Karnataka', now()
     from b, generate_series(1, $2::int) i`,
    [lister, n, tag],
  );
  // One business for each buyer, with a package, a slot, and that buyer's request and job.
  await pg.query(
    `insert into trades.providers (listing_code, posted_by_user_id, status, business_name, category,
       locality, city, pincode, published_at)
     select 'SRV-2026-' || lpad(($2 * 1000 + 500 + i)::text, 6, '0'), $1, 'published', 'Trade ' || i, 'plumbers',
       'Centre', 'mine-' || $3, '999999', now()
     from generate_series(1, $2::int) i`,
    [lister, n, tag],
  );
  await pg.query(
    `with offering as (
       insert into trades.service_offerings (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
       select id, 'plumbers', 'Visit', 15000, 'visit', 'Inspection', array['999999']
       from trades.providers where posted_by_user_id = $1 returning id)
     insert into trades.service_slots (offering_id, starts_at, ends_at)
     select id, '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z' from offering`,
    [lister],
  );
  const work = [
    `insert into trades.service_requests (customer_id, service_id, brief, pincode, address)
     select u.id, 'plumbers', 'Fix a tap ' || p.listing_code, '999999', 'House 1' ${askers()}`,
    `insert into trades.request_recipients (request_id, provider_id) select r.id, p.id ${requested()}`,
    `insert into trades.service_quotes (request_id, provider_id, price_paise, scope, exclusions, materials, expires_at)
     select r.id, p.id, 15000, 'Repair', 'Parts', 'Yours', '2099-01-01' ${requested()}`,
    `insert into trades.service_messages (request_id, provider_id, sender_id, body)
     select r.id, p.id, r.customer_id, 'Hello' ${requested()}`,
    `insert into trades.service_attachments (request_id, storage_key, file_name)
     select r.id, 'service_requests/' || p.listing_code, 'plan.pdf' ${requested()}`,
    `insert into trades.service_jobs (customer_id, provider_id, service_id, request_id, price_paise, scope,
       address, pincode, niche, arrival_code, idempotency_key)
     select r.customer_id, p.id, 'plumbers', r.id, 15000, 'Repair', 'House 1', '999999', 'plumbing', '123456',
       gen_random_uuid() ${requested()}`,
  ];
  function askers() {
    return `from generate_series(1, ${n}) i
      join identity.users u on u.full_name = 'Buyer ${tag} ' || i
      join trades.providers p on p.listing_code = 'SRV-2026-' || lpad((${n * 1000 + 500} + i)::text, 6, '0')`;
  }
  function requested() {
    return `from trades.service_requests r
      join trades.providers p on r.brief = 'Fix a tap ' || p.listing_code and p.posted_by_user_id = '${lister}'`;
  }
  for (const statement of work) await pg.query(statement);
  await pg.query(
    `insert into trades.service_events (job_id, actor_id, action)
     select j.id, j.customer_id, 'requested' from trades.service_jobs j
     join trades.providers p on p.id = j.provider_id where p.posted_by_user_id = $1`,
    [lister],
  );
}

/** The number in the codes of the one project and one expert that hold `n` of everything. */
const recordNumber = (n: number) => String(n * 1000 + 900).padStart(6, '0');

/**
 * The pages of one record that holds `n` of everything: a project, an expert and a shop,
 * all kept by a person of their own so the lists above keep their length. After `seedSize`,
 * whose buyers it uses and whose enquiries go to every shop there is.
 */
async function seedRecords(pg: PGlite, n: number) {
  const tag = `n${n}`;
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
    [`+9173000000${n}`, `Keeper ${tag}`],
  );
  const keeper = rows[0]!.id;
  await pg.query(
    `insert into identity.sessions (user_id, token_hash, expires_at) values ($1, $2, '2099-01-01')`,
    [keeper, hashSessionToken(`token-keeper-${tag}`)],
  );

  const project = await firstValue(
    pg,
    `with b as (
       insert into estate.builders (slug, name, managed_by_user_id) values ('keeper-' || $2, 'Keepers', $1)
       returning id)
     insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       rera_number, rera_state, name, locality_public, city, state, published_at)
     select 'PRJ-2026-' || $3, b.id, $1, 'published', 'under_construction', 'PRM/KA/RERA/1', 'Karnataka',
       'Keeper Towers', 'Centre', 'kept-' || $2, 'Karnataka', now() from b returning id`,
    [keeper, tag, recordNumber(n)],
  );
  await pg.query(
    `insert into estate.project_configurations (project_id, property_type, bedrooms, sort_order)
     select $1, 'apartment', 2, i from generate_series(1, $2::int) i`,
    [project, n],
  );
  await pg.query(
    `insert into estate.project_media (project_id, kind, url, storage_key, content_type, size_bytes, sort_order)
     select $1, 'photo', '/x', 'projects/' || $3 || '-' || i, 'image/jpeg', 10, i from generate_series(1, $2::int) i`,
    [project, n, tag],
  );
  await pg.query(
    `insert into estate.listings (listing_code, posted_by_user_id, project_id, purpose, status, title,
       locality_public, city, state, pincode, property_type, bedrooms, relationship, monthly_rent_paise, published_at)
     select 'PROP-2026-' || lpad(($3 * 1000 + 900 + i)::text, 6, '0'), $1, $2, 'rent', 'published', 'Unit ' || i,
       'Centre', 'kept-' || $4, 'Karnataka', '999999', 'apartment', 2, 'owner', 1500000, now()
     from generate_series(1, $3::int) i`,
    [keeper, project, n, tag],
  );

  const expert = await firstValue(
    pg,
    `insert into trades.providers (listing_code, posted_by_user_id, status, business_name, category,
       locality, city, pincode, published_at)
     values ('SRV-2026-' || $2, $1, 'published', 'Keeper Works', 'plumbers', 'Centre', 'kept-' || $3, '999999', now())
     returning id`,
    [keeper, recordNumber(n), tag],
  );
  await pg.query(
    `insert into trades.professional_portfolio (provider_id, title, description, image_url, category, year, city)
     select $1, 'Work ' || i, 'A job', '', 'plumbers', 2025, 'Centre' from generate_series(1, $2::int) i`,
    [expert, n],
  );
  await pg.query(
    `with offering as (
       insert into trades.service_offerings (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
       select $1, 'plumbers', 'Visit ' || i, 15000, 'visit', 'Inspection', array['999999']
       from generate_series(1, $2::int) i returning id)
     insert into trades.service_slots (offering_id, starts_at, ends_at)
     select id, '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z' from offering`,
    [expert, n],
  );
  await pg.query(
    `with job as (
       insert into trades.service_jobs (customer_id, provider_id, service_id, price_paise, scope, address,
         pincode, niche, arrival_code, idempotency_key, status)
       select id, $1, 'plumbers', 15000, 'Repair', 'House 1', '999999', 'plumbing', '123456',
         gen_random_uuid(), 'completed'
       from identity.users where full_name like 'Buyer ' || $2 || ' %' returning id)
     insert into trades.service_reviews (job_id, rating, body) select id, 5, 'Good work' from job`,
    [expert, tag],
  );

  const shop = await firstValue(
    pg,
    `with application as (
       insert into identity.seller_applications (user_id, reference_number, submitted_at, status, reviewed_at, business_name)
       values ($1, 'SEL-' || $2, now(), 'approved', now(), 'Keeper Traders') returning id)
     insert into identity.sellers (user_id, application_id, business_name, status, commission_bp)
     select $1, id, 'Keeper Traders', 'active', 500 from application returning id`,
    [keeper, tag],
  );
  await pg.query(
    `insert into orders.material_enquiries (user_id, seller_id, pincode, message)
     select id, $1, '999999', 'Please quote a price' from identity.users where full_name like 'Buyer ' || $2 || ' %'`,
    [shop, tag],
  );
  // Paid and still on hold, so the statement also looks for the next release date.
  await pg.query(
    `with sold as (
       insert into orders.orders (order_code, user_id, seller_id, status, payment_status, paid_at, gateway_order_id,
         gateway_payment_id, delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
         subtotal_paise, gst_paise, delivery_paise, total_paise, delivery_code, payout_release_at)
       select 'ORD-2026-' || lpad(($2 * 1000 + i)::text, 6, '0'), $3, $1, 'delivered', 'paid', now(),
         'gw-order-' || $4 || i, 'gw-pay-' || $4 || i, 'Site', '9000000000', '999999', 'House 1', 'morning',
         40000, 0, 0, 40000, '1234', '2099-01-01'
       from generate_series(1, $2::int) i returning id)
     insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
     select $1, 'sale', 38000, 40000, 2000, id, 'Sale' from sold`,
    [shop, n, keeper, tag],
  );
}

type Page = { items: { buyerPhone?: string | null }[]; total?: number };
type Case = {
  name: string;
  path: (tag: string) => string;
  as: (tag: string) => string | null;
  check?: (items: Page['items'], body: unknown) => void;
  /** The lists in an answer that holds more than one, and how long each should be for `n`. */
  lists?: (body: unknown, n: number) => [unknown[], number][];
};

const anonymous = () => null;
/** The named lists of one record's answer, each `n` long. */
const nested = (body: unknown, names: string[], n: number) =>
  names.map((name): [unknown[], number] => [(body as Record<string, unknown[]>)[name]!, n]);
const cases: Case[] = [
  { name: 'listing search', path: (t) => `/v1/listings/search?city=${t}`, as: anonymous },
  { name: 'provider search', path: (t) => `/v1/providers/search?city=${t}`, as: anonymous },
  // Without a limit the route sends everything; with one it takes the paged query.
  { name: 'materials SKU search', path: (t) => `/v1/catalogue/skus?q=${t}`, as: anonymous },
  { name: 'materials SKU search, paged', path: (t) => `/v1/catalogue/skus?q=${t}&limit=24`, as: anonymous },
  {
    name: 'requirement browse, numbers shared',
    path: (t) => `/v1/listings/requirements?city=${t}`,
    as: () => 'owner',
    check: (items) => {
      const phones = items.map((item) => item.buyerPhone);
      assert.ok(phones.every((phone) => /^\+9170\d{8}$/.test(phone ?? '')), JSON.stringify(phones));
      assert.equal(new Set(phones).size, items.length, 'each row carries its own buyer’s number');
    },
  },
  { name: 'my support tickets', path: () => '/v1/support/tickets', as: (t) => `saver-${t}` },
  { name: 'my requirement answers', path: () => '/v1/listings/requirements/answers', as: (t) => `saver-${t}` },
  { name: 'my material enquiries', path: () => '/v1/materials/enquiries', as: (t) => `saver-${t}` },
  { name: 'shortlist', path: () => '/v1/listings/shortlist', as: (t) => `saver-${t}` },
  {
    name: 'received leads',
    path: () => '/v1/contact-reveals/received',
    as: (t) => `lister-${t}`,
    // A reveal and a written enquiry for each home.
    lists: (body, n) => [[(body as Page).items, 2 * n]],
  },
  { name: 'my notifications', path: () => '/v1/notifications', as: (t) => `lister-${t}` },
  { name: 'my listings', path: () => '/v1/listings', as: (t) => `lister-${t}` },
  { name: 'my saved searches', path: () => '/v1/listings/saved-searches', as: (t) => `lister-${t}` },
  { name: 'my projects', path: () => '/v1/projects/mine', as: (t) => `lister-${t}` },
  {
    name: 'services workspace',
    path: () => '/v1/services/workspace',
    as: (t) => `lister-${t}`,
    lists: (body, n) => {
      const { offerings, requests, jobs } = body as Record<'offerings' | 'requests' | 'jobs', unknown[]>;
      return [
        [offerings, n],
        [requests, n],
        [jobs, n],
      ];
    },
  },
  { name: 'my service businesses', path: () => '/v1/providers/mine', as: (t) => `lister-${t}` },
  {
    name: 'project page',
    path: (t) => `/v1/projects/public/PRJ-2026-${recordNumber(Number(t.slice(1)))}`,
    as: anonymous,
    lists: (body, n) => nested(body, ['configurations', 'media', 'listingCodes'], n),
  },
  {
    name: 'expert page',
    path: (t) => `/v1/services/professionals/SRV-2026-${recordNumber(Number(t.slice(1)))}`,
    as: anonymous,
    lists: (body, n) => nested(body, ['portfolio', 'offerings', 'reviews'], n),
  },
  { name: 'seller enquiries', path: () => '/v1/seller/enquiries', as: (t) => `keeper-${t}` },
  {
    name: 'seller statement',
    path: () => '/v1/seller/statement',
    as: (t) => `keeper-${t}`,
    check: (_items, body) => assert.match(String((body as { nextReleaseAt: unknown }).nextReleaseAt), /^2099-01-01/),
  },
];

test('hot list routes send the same number of queries for 2 rows as for 15', async (t) => {
  // Not closeAfterEach: that would close it after the first subtest.
  const pg = new PGlite({ extensions: { pg_trgm } });
  t.after(() => pg.close());
  await migrate(drizzle(pg), { migrationsFolder });
  const storageDir = await mkdtemp(join(tmpdir(), 'query-count-'));
  t.after(() => rm(storageDir, { recursive: true, force: true }));
  await seed(pg, storageDir);
  await seedSize(pg, FEW);
  await seedSize(pg, MANY);
  await seedLister(pg, FEW);
  await seedLister(pg, MANY);
  await seedRecords(pg, FEW);
  await seedRecords(pg, MANY);

  let statements: string[] = [];
  const db = drizzle(pg, { logger: { logQuery: (query) => void statements.push(query) } });
  const server = buildApp(db as never, storageDir).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const measure = async (route: Case, n: number) => {
    const tag = `n${n}`;
    const who = route.as(tag);
    statements = [];
    const response = await fetch(base + route.path(tag), {
      headers: who ? { authorization: `Bearer token-${who}` } : {},
    });
    const text = await response.text();
    const sent = statements;
    assert.equal(response.status, 200, text);
    const body = JSON.parse(text) as Page | Page['items'];
    const items = Array.isArray(body) ? body : body.items;
    for (const [list, expected] of route.lists?.(body, n) ?? [[items, n] as [unknown[], number]]) {
      assert.equal(list.length, expected, `${route.path(tag)} should return all ${expected} seeded rows`);
    }
    route.check?.(items, body);
    return sent;
  };

  for (const route of cases) {
    await t.test(route.name, async () => {
      const few = await measure(route, FEW);
      const many = await measure(route, MANY);
      assert.ok(few.length > 0, 'the counter saw nothing');
      assert.equal(
        many.length,
        few.length,
        `${few.length} statements for ${FEW} rows, ${many.length} for ${MANY}:\n${many.join('\n---\n')}`,
      );
    });
  }
});
