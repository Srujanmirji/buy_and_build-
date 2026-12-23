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

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

/** About 30 ms when each product looks its group up by index, over 5 s when it walks every code. */
const TOO_SLOW_MS = 1_500;

test('a page of a big catalogue stays quick when one product has many sizes', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`
    insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing;
    insert into catalogue.skus (sku_code, name, category, brand, unit)
      select 'gen-' || n, 'Product ' || n, 'steel', 'acme', 'piece' from generate_series(1, 10000) n;
    with made as (
      insert into catalogue.product_groups (name, category, brand, option_names)
        values ('TMT Bar', 'steel', 'acme', '{Diameter}') returning id
    )
    insert into catalogue.skus (sku_code, name, category, brand, unit, group_id, option_values)
      select 'aaa-' || n, 'TMT Bar ' || n || ' mm', 'steel', 'acme', 'kg', made.id, jsonb_build_object('Diameter', n || ' mm')
      from made, generate_series(1, 40) n;
    analyze catalogue.skus;
  `);
  const orders = new OrdersService(new OrdersRepository(db as never));

  const started = performance.now();
  const { items } = await orders.catalogue({ category: 'steel', limit: '24', offset: '0' });
  const tookMs = performance.now() - started;

  assert.equal(items.length, 24);
  assert.ok(items.every((item) => item.group?.optionCount === 40), 'the sizes sit side by side, first');
  // Admins may put an underscore in a code; its page must still open.
  await pg.exec(`update catalogue.skus set sku_code = 'ultra_opc_53' where sku_code = 'gen-1'`);
  assert.equal((await orders.catalogue({ code: 'ultra_opc_53' })).items.length, 1);
  // No limit is a page too, still counted in full; products asked for by name all come back.
  const unasked = await orders.catalogue({});
  assert.equal(new Set(unasked.items.map((item) => item.id)).size, 100);
  assert.equal(unasked.total, 10_040);
  const codes = Array.from({ length: 50 }, (_, index) => `gen-${index + 2}`).join(',');
  assert.equal((await orders.catalogue({ code: codes })).items.length, 50);
  assert.ok(tookMs < TOO_SLOW_MS, `one page took ${Math.round(tookMs)} ms`);
});

const HERE = '580020';

/** Three sellers (two reach HERE), 60 products, a third of them sizes of one product. */
async function shelf() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`
    delete from catalogue.offers;
    delete from catalogue.skus;
    insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing;
    insert into identity.users (phone) select '+91980000010' || n from generate_series(1, 3) n;
    insert into identity.seller_applications (user_id, reference_number) select id, phone from identity.users where phone like '+91980000010%';
    insert into identity.sellers (user_id, application_id, business_name, commission_bp)
      select u.id, a.id, 'Seller ' || right(u.phone, 1), 250
      from identity.users u join identity.seller_applications a on a.user_id = u.id where u.phone like '+91980000010%';
    insert into identity.seller_pincodes (seller_id, pincode)
      select id, case business_name when 'Seller 3' then '560001' else '${HERE}' end from identity.sellers;
    insert into catalogue.product_groups (name, category, brand, option_names)
      select 'Sizes ' || n, 'cement', 'acme', '{Size}' from generate_series(0, 3) n;
    insert into catalogue.skus (sku_code, name, category, brand, unit, is_active, group_id, option_values)
      select substr(md5(n::text), 1, 8), 'Product ' || n || case when n % 2 = 0 then ' even' else '' end,
        case when n % 5 = 0 then 'steel' else 'cement' end, 'acme', 'bag', n % 7 <> 0, g.id,
        case when g.id is null then '{}' else jsonb_build_object('Size', n::text) end
      from generate_series(1, 60) n left join catalogue.product_groups g on n % 3 = 0 and g.name = 'Sizes ' || (n % 4);
    insert into catalogue.offers (sku_id, seller_id, price_paise, in_stock, is_active)
      select k.id, s.id, 1000 + 100 * (abs(hashtext(k.sku_code || s.business_name)) % 9), abs(hashtext(s.business_name || k.sku_code)) % 4 <> 0, k.sku_code !~ '^c'
      from catalogue.skus k, identity.sellers s where abs(hashtext(k.sku_code || s.business_name || 'x')) % 3 <> 0;
    insert into catalogue.offers (sku_id, price_paise) select id, 900 from catalogue.skus where sku_code ~ '^[0-4]';
  `);
  return { pg, repository: new OrdersRepository(db as never) };
}

test('the shelf keeps its order: buyable first, sizes side by side, or by the cheapest price here', async (t) => {
  const saved = process.env.MATERIALS_ORDERING;
  t.after(() => {
    if (saved === undefined) delete process.env.MATERIALS_ORDERING;
    else process.env.MATERIALS_ORDERING = saved;
  });
  const { pg, repository } = await shelf();
  // The rules spelt out one product at a time, to hold the grouped query to them.
  const { rows: products } = await pg.query<{ code: string; category: string; place: string; name: string; here: number | null; own: number | null }>(`
    select k.sku_code as code, k.category, k.name,
      coalesce((select min(o.sku_code) from catalogue.skus o where o.group_id = k.group_id and o.is_active), k.sku_code) as place,
      (select min(o.price_paise)::int from catalogue.offers o join identity.seller_pincodes p on p.seller_id = o.seller_id and p.pincode = '${HERE}'
        where o.sku_id = k.id and o.is_active) as here,
      (select min(o.price_paise)::int from catalogue.offers o where o.sku_id = k.id and o.seller_id is null and o.is_active) as own
    from catalogue.skus k where k.is_active`);
  const compare = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

  for (const isOrdering of [true, false]) {
    process.env.MATERIALS_ORDERING = String(isOrdering);
    for (const pincode of [HERE, null]) {
      const priceOf = (product: (typeof products)[number]) => {
        const reach = [pincode === null ? null : product.here, isOrdering ? product.own : null];
        const prices = reach.filter((price) => price !== null);
        return prices.length === 0 ? null : Math.min(...prices);
      };
      for (const sort of ['relevance', 'price_asc', 'price_desc'] as const) {
        for (const q of [undefined, 'even']) {
          const expected = products
            .filter((product) => q === undefined || product.name.includes(q))
            .toSorted((a, b) => {
              const [first, second] = [priceOf(a), priceOf(b)];
              const byPrice = (first ?? 0) - (second ?? 0);
              return (
                Number(first === null) - Number(second === null) ||
                (sort === 'relevance'
                  ? compare(a.category, b.category) || compare(a.place, b.place)
                  : sort === 'price_asc' ? byPrice : -byPrice) ||
                compare(a.code, b.code)
              );
            })
            .map((product) => product.code);
          const walked: string[] = [];
          for (let offset = 0; offset < expected.length; offset += 7) {
            const rows = await repository.listActiveSkus(pincode, { sort, page: { limit: 7, offset }, ...(q ? { q } : {}) });
            walked.push(...new Set(rows.map((row) => row.skuCode)));
          }
          assert.deepEqual(walked, expected, JSON.stringify({ isOrdering, pincode, sort, q }));
        }
      }
    }
  }
});

test('the filters never hold more than one database connection for a visitor', async () => {
  const { pg, repository } = await shelf();
  let running = 0;
  let most = 0;
  const query = pg.query.bind(pg);
  pg.query = (async (...args: Parameters<typeof query>) => {
    running += 1;
    most = Math.max(most, running);
    try {
      return await query(...args);
    } finally {
      running -= 1;
    }
  }) as typeof pg.query;

  await repository.catalogueFacets(HERE, { inStock: true });

  assert.equal(most, 1);
});
