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

/** A seller approved with one priced product, for what he does to his shop after. */
async function openShop() {
  const base = await setup();
  const { pg, cement, applicant, admin, service } = base;
  await service.submit(
    application({ pincodes: ['580020'], offers: [{ skuId: cement, pricePaise: 36500 }] }),
    applicant,
    'BNB-SELLER-2026-100009',
  );
  await approve(pg, service, admin);
  const shop = (query: Record<string, unknown> = {}) => service.products(applicant, { mine: 'true', ...query });
  return { ...base, shop };
}

test('a product chosen without a price waits in his shop, where no buyer can see it', async () => {
  const { pg, cement, ppc, applicant, admin, service } = await setup();
  await service.submit(
    application({ pincodes: ['580020'], offers: [{ skuId: cement, pricePaise: 36500 }, { skuId: ppc }] }),
    applicant,
    'BNB-SELLER-2026-100008',
  );
  // The reviewer sees it was chosen, with no price.
  const [waiting] = await service.listForReview();
  assert.deepEqual(waiting?.listing?.products.map((product) => product.pricePaise), [36500, null]);

  await approve(pg, service, admin);

  const offers = (await pg.query<{ sku_id: string }>('select sku_id from catalogue.offers')).rows;
  assert.deepEqual(offers.map((offer) => offer.sku_id), [cement]);

  const all = await service.products(applicant, { mine: 'true' });
  assert.deepEqual([all.total, all.myOfferCount, all.needPriceCount], [2, 2, 1]);
  const unpriced = await service.products(applicant, { needs: 'price' });
  assert.deepEqual(unpriced.items.map((item) => [item.id, item.isMine, item.myPricePaise]), [[ppc, true, null]]);

  // Priced, it goes on sale and is no longer waiting.
  await service.saveOffer(applicant, { skuId: ppc, pricePaise: 34000 });
  assert.equal((await service.products(applicant, { mine: 'true' })).needPriceCount, 0);
});

test('many products are saved at once; no price never wipes the one a product has', async () => {
  const { pg, cement, ppc, applicant, service, shop } = await openShop();
  await pg.query('update catalogue.offers set min_order_qty = 10, mrp_paise = 40000');

  await service.saveProducts(applicant, { offers: [{ skuId: cement }, { skuId: ppc }] });
  const ticked = await shop();
  assert.deepEqual(ticked.items.map((item) => [item.id, item.myPricePaise]).sort(), [[cement, 36500], [ppc, null]].sort());

  await service.saveProducts(applicant, {
    offers: [
      { skuId: cement, pricePaise: 41000, stockQty: 0 },
      { skuId: ppc, pricePaise: 34000, stockQty: 200, dispatchDays: 1 },
    ],
  });
  const priced = await shop();
  assert.deepEqual([priced.needPriceCount, priced.outOfStockCount], [0, 1]);
  assert.deepEqual((await shop({ needs: 'stock' })).items.map((item) => item.id), [cement]);
  // His minimum stays; an MRP the new price passed goes.
  const [offer] = (
    await pg.query<{ min_order_qty: number; mrp_paise: string | null }>(
      'select min_order_qty, mrp_paise from catalogue.offers where sku_id = $1',
      [cement],
    )
  ).rows;
  assert.deepEqual([offer?.min_order_qty, offer?.mrp_paise], [10, null]);

  await assert.rejects(service.saveProducts(applicant, { offers: [] }), { code: 'NO_PRODUCTS' });
  await assert.rejects(service.saveProducts(applicant, { offers: [{ skuId: cement, pricePaise: 0 }] }), { code: 'INVALID_PRICE' });
  await assert.rejects(
    service.saveProducts(applicant, { offers: [{ skuId: '00000000-0000-4000-8000-000000000000' }] }),
    { code: 'SKU_NOT_FOUND' },
  );
});

test('a product taken out of his shop is off sale, and can come back', async () => {
  const { pg, cement, ppc, applicant, service, shop } = await openShop();
  await service.saveProducts(applicant, { offers: [{ skuId: ppc }] });

  await service.removeProducts(applicant, { skuIds: [cement, ppc] });
  assert.equal((await shop()).total, 0);
  const [offer] = (await pg.query<{ is_active: boolean }>('select is_active from catalogue.offers')).rows;
  assert.equal(offer?.is_active, false);

  await service.saveProducts(applicant, { offers: [{ skuId: cement, pricePaise: 37000 }] });
  assert.deepEqual((await shop()).items.map((item) => item.myPricePaise), [37000]);
});

test('nobody changes a shop before they are approved', async () => {
  const { cement, applicant, service } = await setup();
  await assert.rejects(service.saveProducts(applicant, { offers: [{ skuId: cement }] }));
  await assert.rejects(service.removeProducts(applicant, { skuIds: [cement] }));
});

test('products are browsed by shelf, three levels deep, with brand names and no demo products', async () => {
  const { pg, cement, ppc, sku, applicant, service } = await setup();
  const demo = await sku('DEMO-001');
  await pg.query(`update catalogue.skus set subcategory = 'opc', product_type = 'opc_53_grade' where id = $1`, [cement]);
  await pg.query(`update catalogue.skus set subcategory = 'ppc' where id = $1`, [ppc]);

  const cementShelf = (await service.shelves()).find((shelf) => shelf.slug === 'cement');
  assert.equal(cementShelf?.count, 2);
  assert.deepEqual(
    cementShelf?.subcategories.map((sub) => [sub.slug, sub.count, sub.subcategories.map((type) => type.slug)]),
    [
      ['opc', 1, ['opc_53_grade']],
      ['ppc', 1, []],
    ],
  );

  const ids = async (query: Record<string, unknown>) =>
    (await service.catalogueForApplicant(query)).items.map((item) => item.id);
  assert.deepEqual(await ids({ subcategory: 'opc' }), [cement]);
  assert.deepEqual(await ids({ subcategory: 'opc_53_grade' }), [cement]);
  const all = await service.catalogueForApplicant({});
  assert.equal(all.total, 2);
  assert.ok(all.items.every((item) => item.brand === 'Acme' && item.isMine === false));

  // Nor can a demo product be sent by its id.
  await assert.rejects(
    service.submit(application({ pincodes: ['580020'], offers: [{ skuId: demo, pricePaise: 100 }] }), applicant, 'REF-D'),
    { code: 'SKU_NOT_FOUND' },
  );
});

/** Private storage that remembers what it holds. */
function rememberingStorage() {
  const files = new Map<string, Buffer>();
  let count = 0;
  return {
    files,
    async save(folder: string, bytes: Buffer, contentType: string) {
      const key = `${folder}/file-${++count}`;
      files.set(key, bytes);
      return { key, contentType, sizeBytes: bytes.length };
    },
    async remove(key: string) {
      files.delete(key);
    },
  };
}

const SCAN = Buffer.from('%PDF-1.4');

test('a first-time applicant uploads, applies, is asked for more, uploads again and resubmits', async () => {
  const { pg, cement, applicant, admin, repository } = await setup();
  const storage = rememberingStorage();
  const service = new SellerService(repository, storage as never);
  const listing = { pincodes: ['580020'], offers: [{ skuId: cement, pricePaise: 36500 }] };
  const upload = (kind: string, name: string) =>
    service.saveDocument(applicant, kind, SCAN, 'application/pdf', name);

  // Opening the Identity step before sending anything is not an error.
  assert.deepEqual(await service.myDocuments(applicant), []);

  // Two scans at once, as somebody quick would send them: one application holds both.
  const [pan] = await Promise.all([upload('pan', 'blurry.pdf'), upload('gst_certificate', 'gst.pdf')]);
  assert.equal('storageKey' in pan, false, 'the applicant is told nothing about where the file is');
  const draft = await service.mine(applicant);
  assert.equal(draft?.status, 'draft');
  assert.deepEqual(await service.listForReview(), [], 'a draft is not in the staff queue');

  const sent = await service.submit(application(listing), applicant, 'BNB-SELLER-2026-999999');
  assert.equal(sent.status, 'submitted');
  assert.equal(sent.referenceNumber, draft?.referenceNumber, 'the reference does not change on sending');

  const [queued] = await service.listForReview();
  const forReviewer = await service.documentsForReview(queued!.id);
  assert.deepEqual(forReviewer.map((document) => document.kind), ['gst_certificate', 'pan']);

  await service.review({
    id: queued!.id,
    decision: 'more_info_required',
    feedback: 'The PAN card is blurry.',
    adminUserId: admin,
  });
  assert.equal((await service.mine(applicant))?.reviewerFeedback, 'The PAN card is blurry.');

  await upload('pan', 'clear.pdf');
  assert.equal(storage.files.size, 2, 'the blurry scan is gone from storage');
  const again = await service.submit(
    { ...application(listing), business: { businessName: 'Dharwad Traders and Sons' } },
    applicant,
    'BNB-SELLER-2026-999998',
  );
  assert.deepEqual(
    [again.status, again.reviewerFeedback, again.businessName, again.referenceNumber],
    ['submitted', null, 'Dharwad Traders and Sons', draft?.referenceNumber],
  );

  await approve(pg, service, admin);
  await assert.rejects(upload('pan', 'late.pdf'), { code: 'APPLICATION_LOCKED' });
  await assert.rejects(
    service.submit(application(listing), applicant, 'BNB-SELLER-2026-999997'),
    { code: 'APPLICATION_LOCKED' },
    'an approved seller cannot send themselves back to the queue',
  );
  assert.equal((await service.mine(applicant))?.status, 'approved');
  const kept = await service.documentsForReview(queued!.id);
  assert.deepEqual(kept.map((document) => document.originalName), ['gst.pdf', 'clear.pdf']);
});

test('an applicant who sent no documents can add them afterwards', async () => {
  const { cement, applicant, repository } = await setup();
  const service = new SellerService(repository, rememberingStorage() as never);
  await service.submit(
    application({ pincodes: ['580020'], offers: [{ skuId: cement, pricePaise: 36500 }] }),
    applicant,
    'BNB-SELLER-2026-100020',
  );

  await service.saveDocument(applicant, 'pan', SCAN, 'application/pdf', 'pan.pdf');

  const [queued] = await service.listForReview();
  assert.equal(queued?.status, 'submitted');
  assert.equal((await service.documentsForReview(queued!.id)).length, 1);
});

test('a deleted account cannot start an application by uploading, and keeps no scan', async () => {
  const { pg, applicant, repository } = await setup();
  const storage = rememberingStorage();
  await pg.query('update identity.users set disabled_at = now() where id = $1', [applicant]);

  await assert.rejects(
    new SellerService(repository, storage as never).saveDocument(applicant, 'pan', SCAN, 'application/pdf', 'pan.pdf'),
    { code: 'ACCOUNT_DISABLED' },
  );
  assert.equal(storage.files.size, 0);
  assert.equal((await pg.query('select 1 from identity.seller_applications')).rows.length, 0);
});

test('the review queue holds only what is waiting: longest wait first, those waiting on the applicant last', async () => {
  const { pg, service } = await setup();
  // 60 newer decided applications, which used to push the waiting ones out.
  await pg.exec(`
    with people as (
      insert into identity.users (phone)
      select '+9197' || lpad(n::text, 8, '0') from generate_series(1, 64) n returning id, phone
    )
    insert into identity.seller_applications (user_id, reference_number, status, submitted_at)
    select id, 'REF-' || right(phone, 2)::int,
      (case right(phone, 2)::int
        when 61 then 'more_info_required' when 62 then 'submitted' when 63 then 'submitted' when 64 then 'draft'
        else case when right(phone, 2)::int % 2 = 0 then 'approved' else 'rejected' end
      end)::identity.application_status,
      case right(phone, 2)::int
        when 61 then now() - interval '9 days' when 62 then now() - interval '2 days'
        when 63 then now() - interval '3 days' when 64 then null else now()
      end
    from people`);

  const queue = await service.listForReview();
  assert.deepEqual(queue.map((row) => row.referenceNumber), ['REF-63', 'REF-62', 'REF-61']);
});
