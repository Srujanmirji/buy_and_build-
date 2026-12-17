import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { SellerRepository } from './seller.repository.js';
import { SellerService } from './seller.service.js';

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY ??= randomBytes(32).toString('base64');

/**
 * A materials seller applies with the pincodes he delivers to and the
 * catalogue products he sells, and is live the moment he is approved: against
 * the real repository, migrations and Postgres, because "in the same
 * transaction" is exactly what a fake cannot show.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;

  await pg.exec(`insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`);
  const sku = (code: string, isActive = true) =>
    one(
      `insert into catalogue.skus (sku_code, name, brand, category, unit, is_active)
       values ($1, $2, 'acme', 'cement', 'bag', $3) returning id`,
      [code, `Cement ${code}`, isActive],
    );

  const cement = await sku('CEM-1');
  const ppc = await sku('CEM-2');
  const applicant = await one(`insert into identity.users (phone) values ('+919800000101') returning id`);
  const admin = await one(`insert into identity.users (phone, role) values ('+919800000102', 'admin') returning id`);

  const repository = new SellerRepository(db as never);
  const service = new SellerService(repository, {} as never);

  return { pg, cement, ppc, sku, applicant, admin, repository, service };
}

const application = (listing: unknown) => ({
  selling: { selectedTypes: ['materials'] },
  business: { businessName: 'Dharwad Traders' },
  listing,
});

async function approve(pg: PGlite, service: SellerService, admin: string) {
  const [row] = (await pg.query<{ id: string }>('select id from identity.seller_applications')).rows;
  await service.review({ id: row!.id, decision: 'approved', feedback: '', adminUserId: admin });
}

test('approval puts the applicant live: his pincodes and his prices', async () => {
  const { pg, cement, ppc, applicant, admin, service } = await setup();

  await service.submit(
    application({
      pincodes: ['580020', '580021'],
      offers: [
        { skuId: cement, pricePaise: 36500 },
        { skuId: ppc, pricePaise: 34000 },
      ],
    }),
    applicant,
    'BNB-SELLER-2026-100001',
  );
  // Nothing is live while he waits.
  assert.equal((await pg.query('select 1 from catalogue.offers')).rows.length, 0);

  await approve(pg, service, admin);

  const pincodes = (
    await pg.query<{ pincode: string }>('select pincode from identity.seller_pincodes order by pincode')
  ).rows.map((row) => row.pincode);
  assert.deepEqual(pincodes, ['580020', '580021']);

  const offers = (
    await pg.query<{ sku_id: string; price_paise: string; in_stock: boolean; is_active: boolean }>(
      'select sku_id, price_paise, in_stock, is_active from catalogue.offers order by price_paise',
    )
  ).rows;
  assert.deepEqual(
    offers.map((offer) => [offer.sku_id, Number(offer.price_paise), offer.in_stock, offer.is_active]),
    [
      [ppc, 34000, true, true],
      [cement, 36500, true, true],
    ],
  );
});

test('a product taken off the catalogue after he applied is left out; the rest go live', async () => {
  const { pg, cement, ppc, applicant, admin, service } = await setup();

  await service.submit(
    application({
      pincodes: ['580020'],
      offers: [
        { skuId: cement, pricePaise: 36500 },
        { skuId: ppc, pricePaise: 34000 },
      ],
    }),
    applicant,
    'BNB-SELLER-2026-100002',
  );
  await pg.query('update catalogue.skus set is_active = false where id = $1', [ppc]);

  await approve(pg, service, admin);

  const offers = (await pg.query<{ sku_id: string }>('select sku_id from catalogue.offers')).rows;
  assert.deepEqual(offers.map((offer) => offer.sku_id), [cement]);
});

test('approved again, he keeps the prices he has changed since', async () => {
  const { pg, cement, applicant, admin, service } = await setup();

  await service.submit(
    application({ pincodes: ['580020'], offers: [{ skuId: cement, pricePaise: 36500 }] }),
    applicant,
    'BNB-SELLER-2026-100003',
  );
  await approve(pg, service, admin);
  await pg.query('update catalogue.offers set price_paise = 38000');

  await approve(pg, service, admin);

  const [offer] = (await pg.query<{ price_paise: string }>('select price_paise from catalogue.offers')).rows;
  assert.equal(Number(offer?.price_paise), 38000);
});

test('a product that is not in the catalogue is refused when he applies', async () => {
  const { pg, sku, applicant, service } = await setup();
  const retired = await sku('CEM-OLD', false);

  await assert.rejects(
    service.submit(
      application({ pincodes: ['580020'], offers: [{ skuId: retired, pricePaise: 100 }] }),
      applicant,
      'BNB-SELLER-2026-100004',
    ),
    { code: 'SKU_NOT_FOUND' },
  );
  assert.equal((await pg.query('select 1 from identity.seller_applications')).rows.length, 0);
});

test('an applicant sees every live catalogue product, and none as his own', async () => {
  const { sku, service } = await setup();
  await sku('CEM-OLD', false);

  const page = await service.catalogueForApplicant({});

  assert.deepEqual(page.items.map((item) => item.skuCode).sort(), ['CEM-1', 'CEM-2']);
  assert.ok(page.items.every((item) => item.myOfferId === null && item.myPricePaise === null));
  assert.equal(page.myOfferCount, 0);
});

test('stock and dispatch time given in the application go live with the price', async () => {
  const { pg, cement, ppc, applicant, admin, service } = await setup();

  await service.submit(
    application({
      pincodes: ['580020'],
      offers: [
        { skuId: cement, pricePaise: 36500, stockQty: 400, dispatchDays: 2 },
        { skuId: ppc, pricePaise: 34000, stockQty: 0, dispatchDays: 0 },
      ],
    }),
    applicant,
    'BNB-SELLER-2026-100009',
  );
  await approve(pg, service, admin);

  const offers = (
    await pg.query<{ sku_id: string; stock_qty: number; in_stock: boolean; dispatch_days: number }>(
      'select sku_id, stock_qty, in_stock, dispatch_days from catalogue.offers order by price_paise desc',
    )
  ).rows;
  assert.deepEqual(
    offers.map((offer) => [offer.sku_id, offer.stock_qty, offer.in_stock, offer.dispatch_days]),
    [
      [cement, 400, true, 2],
      // Counting to zero is out of stock.
      [ppc, 0, false, 0],
    ],
  );
});

test('the applicant catalogue labels each option with its product and values, options together', async () => {
  const { pg, cement, ppc, service } = await setup();
  const group = (
    await pg.query<{ id: string }>(
      `insert into catalogue.product_groups (name, category, brand, option_names)
       values ('Acme Cement', 'cement', 'acme', '{Grade}') returning id`,
    )
  ).rows[0]!.id;
  await pg.query(`update catalogue.skus set group_id = $1, option_values = '{"Grade":"OPC 53"}' where id = $2`, [group, cement]);
  await pg.query(`update catalogue.skus set group_id = $1, option_values = '{"Grade":"PPC"}' where id = $2`, [group, ppc]);
  await pg.query(
    `insert into catalogue.skus (sku_code, name, brand, category, unit) values ('CEM-0', 'Aardvark Cement', 'acme', 'cement', 'bag')`,
  );

  const page = await service.catalogueForApplicant({});

  const byCode = new Map(page.items.map((item) => [item.skuCode, item]));
  assert.equal(byCode.get('CEM-1')?.groupName, 'Acme Cement');
  assert.deepEqual(byCode.get('CEM-1')?.optionNames, ['Grade']);
  assert.deepEqual(byCode.get('CEM-2')?.optionValues, { Grade: 'PPC' });
  assert.equal(byCode.get('CEM-0')?.groupName, null);
  assert.deepEqual(byCode.get('CEM-0')?.optionNames, []);
  // Sorted by product name: Aardvark, then Acme's two options side by side.
  assert.deepEqual(
    page.items.map((item) => item.skuCode),
    ['CEM-0', 'CEM-1', 'CEM-2'],
  );
});
