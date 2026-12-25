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

import { buildApp, seed } from '../test-support/whole-app.js';
import { hashSessionToken } from './identity/identity.service.js';

/**
 * N+1 guard for the hot lists. Each route is asked for 2 rows and for 15, and must send
 * the database the same number of statements both times. The row count is asserted too,
 * or a filter that matched nothing would pass.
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

type Page = { items: { buyerPhone?: string | null }[]; total?: number };
type Case = {
  name: string;
  path: (tag: string) => string;
  as: (tag: string) => string | null;
  check?: (items: Page['items']) => void;
};

const anonymous = () => null;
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
    assert.equal(items.length, n, `${route.path(tag)} should return all ${n} seeded rows`);
    route.check?.(items);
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
