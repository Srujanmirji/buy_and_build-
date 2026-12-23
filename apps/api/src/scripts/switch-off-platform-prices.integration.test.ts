import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { switchOffPlatformPrices } from './switch-off-platform-prices.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

/** Two platform prices, one already off, and a real shop's price on the same product. */
async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`
    insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing;
    insert into catalogue.skus (sku_code, name, brand, category, unit, gst_rate_bp) values
      ('mat-1', 'Acme Cement', 'acme', 'cement', 'bag', 1800),
      ('mat-2', 'Acme Bar', 'acme', 'steel', 'kg', 1800),
      ('mat-3', 'Acme Board', 'acme', 'cement', 'pc', 1800);
    insert into identity.users (phone) values ('+919800000301');
    insert into identity.seller_applications (user_id, reference_number)
      select id, 'SEL-TEST-1' from identity.users;
    insert into identity.sellers (user_id, application_id, business_name)
      select u.id, a.id, 'Real Shop' from identity.users u join identity.seller_applications a on a.user_id = u.id;
    insert into catalogue.offers (sku_id, seller_id, price_paise, is_active)
      select id, null, 38000, sku_code <> 'mat-3' from catalogue.skus;
    insert into catalogue.offers (sku_id, seller_id, price_paise)
      select s.id, x.id, 39000 from catalogue.skus s, identity.sellers x where s.sku_code = 'mat-1';
  `);
  const live = async () =>
    (
      await pg.query<{ code: string; shop: boolean }>(
        `select s.sku_code as code, o.seller_id is not null as shop
         from catalogue.offers o join catalogue.skus s on s.id = o.sku_id where o.is_active order by 1, 2`,
      )
    ).rows;
  return { db, pg, live };
}

test('a dry run lists the prices with no seller and changes nothing', async () => {
  const { db, live } = await setup();
  const before = await live();

  const prices = await switchOffPlatformPrices(db as never, { commit: false });

  assert.deepEqual(prices, [
    { skuCode: 'mat-1', name: 'Acme Cement', pricePaise: 38000 },
    { skuCode: 'mat-2', name: 'Acme Bar', pricePaise: 38000 },
  ]);
  assert.deepEqual(await live(), before);
});

test('with --yes only a shop’s own price is left, and the products stay on the site', async () => {
  const { db, pg, live } = await setup();

  await switchOffPlatformPrices(db as never, { commit: true });

  assert.deepEqual(await live(), [{ code: 'mat-1', shop: true }]);
  const products = await pg.query(
    `select 1 from catalogue.skus where is_active and sku_code like 'mat-%'`,
  );
  assert.equal(products.rows.length, 3);
});

test('running it again finds nothing', async () => {
  const { db } = await setup();
  await switchOffPlatformPrices(db as never, { commit: true });

  assert.deepEqual(await switchOffPlatformPrices(db as never, { commit: true }), []);
});
