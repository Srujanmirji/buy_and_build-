import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { BlocksRepository } from '../blocks/blocks.repository.js';
import { BlocksService } from '../blocks/blocks.service.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { eraseOrdersAccount } from './account-erasure.js';
import { MaterialEnquiriesService } from './material-enquiries.service.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';
import { ShopsService } from './shops.service.js';

/**
 * The materials marketplace while ordering is off, against real Postgres:
 * who counts as a seller near the buyer, what their cards and pages show
 * (ranges, never exact prices or contact details), and enquiries — who gets
 * them, once, and who can read them.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const HERE = '580020';
const GSTIN = '29ABCDE1234F1Z5';

function ordering(t: test.TestContext, value: string | undefined) {
  const saved = process.env.MATERIALS_ORDERING;
  t.after(() => {
    if (saved === undefined) delete process.env.MATERIALS_ORDERING;
    else process.env.MATERIALS_ORDERING = saved;
  });
  if (value === undefined) delete process.env.MATERIALS_ORDERING;
  else process.env.MATERIALS_ORDERING = value;
}

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;

  await pg.exec(`insert into geo.pincodes (pincode, district, state) values
    ('580020', 'DHARWAD', 'KARNATAKA'), ('580001', 'DHARWAD', 'KARNATAKA')`);
  await pg.exec(`insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`);

  let phone = 9800000010;
  const user = async (fullName: string | null = null) => {
    phone += 1;
    return one(`insert into identity.users (phone, full_name) values ($1, $2) returning id`, [`+91${phone}`, fullName]);
  };

  const seller = async (
    name: string,
    { commissionBp = 250 as number | null, status = 'active', pincode = HERE } = {},
  ) => {
    const userId = await user();
    const application = await one(
      `insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id`,
      [userId, `BNB-SELLER-${phone}`],
    );
    const id = await one(
      `insert into identity.sellers (user_id, application_id, business_name, gstin, commission_bp, status)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [userId, application, name, GSTIN, commissionBp, status],
    );
    await pg.query(`insert into identity.seller_pincodes (seller_id, pincode) values ($1, $2)`, [id, pincode]);
    return { id, userId };
  };

  let skuNumber = 0;
  const product = async ({ category = 'cement', rating = 0 } = {}) => {
    skuNumber += 1;
    const skuCode = `SKU-${skuNumber}`;
    const id = await one(
      `insert into catalogue.skus (sku_code, name, brand, category, unit, rating_count, rating_sum)
       values ($1, $2, 'acme', $3, 'bag', $4, $4) returning id`,
      [skuCode, `Product ${skuNumber}`, category, rating],
    );
    return { id, skuCode };
  };
  const offer = async (sellerId: string, skuId: string, { price = 40000, inStock = true } = {}) => {
    await pg.query(
      `insert into catalogue.offers (sku_id, seller_id, price_paise, in_stock) values ($1, $2, $3, $4)`,
      [skuId, sellerId, price, inStock],
    );
  };

  const cement = await product({ rating: 9 });
  const steel = await product({ category: 'steel', rating: 5 });
  const tiles = await product({ category: 'tiles', rating: 1 });
  const sand = await product({ category: 'aggregates', rating: 99 });

  const basaveshwar = await seller('Sri Basaveshwar Traders');
  await offer(basaveshwar.id, cement.id, { price: 36500 });
  await offer(basaveshwar.id, steel.id, { price: 7800 });
  await offer(basaveshwar.id, tiles.id, { price: 5500 });
  await offer(basaveshwar.id, sand.id, { price: 90000, inStock: false });

  const hubli = await seller('Hubli Building Mart');
  await offer(hubli.id, cement.id, { price: 40500 });

  const unready = await seller('No Rate Yet', { commissionBp: null });
  await offer(unready.id, cement.id);
  const suspended = await seller('Suspended Supplies', { status: 'suspended' });
  await offer(suspended.id, cement.id);
  const elsewhere = await seller('Elsewhere Traders', { pincode: '580001' });
  await offer(elsewhere.id, cement.id);

  const repository = new OrdersRepository(db as never);
  const notifications = new NotificationsService(new NotificationsRepository());
  const nothing = async () => null;
  const none = async () => [];
  const blocks = new BlocksService(
    new BlocksRepository(db as never),
    { lead: nothing, requirement: nothing, listing: nothing, builder: nothing, response: nothing } as never,
    { listing: none, provider: none },
  );
  return {
    pg,
    db,
    user,
    sellers: { basaveshwar, hubli, unready, suspended, elsewhere },
    products: { cement, steel, tiles, sand },
    shops: new ShopsService(repository),
    orders: new OrdersService(repository),
    enquiries: new MaterialEnquiriesService(repository, notifications, (buyer, sellerUsers) =>
      blocks.enquiryBlocked(buyer, sellerUsers),
    ),
    repository,
    notifications,
    blocks,
    seller,
    offer,
  };
}

test('sellers near a pincode: only those who can sell here, most products first', async (t) => {
  ordering(t, 'true');
  const { shops } = await setup();

  const { items } = await shops.sellersNearby({ pincode: HERE });

  assert.deepEqual(
    items.map((seller) => [seller.businessName, seller.productCount]),
    [
      ['Sri Basaveshwar Traders', 4],
      ['Hubli Building Mart', 1],
    ],
  );
});

test('a seller card shows three in-stock products as ranges, never the exact price', async () => {
  const { shops } = await setup();

  const [first] = (await shops.sellersNearby({ pincode: HERE })).items;

  assert.deepEqual(
    first?.products.map((product) => [product.skuCode, product.priceRange]),
    [
      // With 18% GST: ₹365 is ₹430.70, shown as ₹400 – ₹460.
      ['SKU-1', { lowPaise: 40000, highPaise: 46000 }],
      ['SKU-2', { lowPaise: 8700, highPaise: 9700 }],
      ['SKU-3', { lowPaise: 6100, highPaise: 6900 }],
    ],
  );
  const body = JSON.stringify(first);
  assert.equal(body.includes('36500'), false, 'the exact price is not sent');
  assert.equal(body.includes('43070'), false, 'nor the exact price with GST');
  assert.equal(body.includes(GSTIN), false);
  assert.equal(body.includes('98000000'), false);
});

test("a seller's page lists everything they sell here, filterable by category", async () => {
  const { shops, sellers } = await setup();

  const page = await shops.sellerShop(sellers.basaveshwar.id, { pincode: HERE });
  assert.equal(page.seller.businessName, 'Sri Basaveshwar Traders');
  assert.equal(page.seller.productCount, 4);
  assert.equal(page.total, 4);
  assert.equal(page.items.length, 4);
  assert.equal(page.items.at(-1)?.inStock, false, 'out of stock comes last');

  const steelOnly = await shops.sellerShop(sellers.basaveshwar.id, { pincode: HERE, category: 'steel' });
  assert.deepEqual(
    steelOnly.items.map((item) => item.skuCode),
    ['SKU-2'],
  );
  assert.equal(steelOnly.total, 1);
  assert.equal(steelOnly.seller.categories.length, 4, 'the filters still list every category');
});

test("a seller's page is not found from a pincode they do not serve, or once they cannot sell", async (t) => {
  ordering(t, 'true');
  const { shops, sellers } = await setup();

  await assert.rejects(shops.sellerShop(sellers.basaveshwar.id, { pincode: '580001' }), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(shops.sellerShop(sellers.suspended.id, { pincode: HERE }), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(shops.sellerShop(sellers.unready.id, { pincode: HERE }), { code: 'SELLER_NOT_HERE' });
  // No such shop at all, anywhere, is a different answer.
  await assert.rejects(shops.sellerShop('not-a-uuid', { pincode: HERE }), { code: 'SELLER_NOT_FOUND' });
  await assert.rejects(shops.sellerShop('11111111-1111-4111-8111-111111111111', { pincode: HERE }), {
    code: 'SELLER_NOT_FOUND',
  });
  await assert.rejects(shops.sellerShop(sellers.basaveshwar.id, {}), { code: 'INVALID_PINCODE' });
});

test('the sellers here who sell a product, cheapest first, with price, stock and dispatch time', async (t) => {
  ordering(t, 'true');
  const { pg, shops, products, sellers } = await setup();
  await pg.query(
    `update catalogue.offers set stock_qty = 400, dispatch_days = 2 where seller_id = $1 and sku_id = $2`,
    [sellers.hubli.id, products.cement.id],
  );

  const { items } = await shops.sellersStocking(products.cement.skuCode, { pincode: HERE });

  assert.deepEqual(
    items.map((seller) => [seller.businessName, seller.pricePaise, seller.stockQty, seller.dispatchDays]),
    [
      // Before GST, as stored; the page adds the product's rate.
      ['Sri Basaveshwar Traders', 36500, null, null],
      ['Hubli Building Mart', 40500, 400, 2],
    ],
  );
  // Still nothing to call them on: that is an enquiry.
  assert.deepEqual(Object.keys(items[0]!).sort(), [
    'businessName',
    'dispatchDays',
    'id',
    'inStock',
    'pricePaise',
    'stockQty',
  ]);
});

test('a product with options lists its live options, sizes in reading order', async () => {
  const { pg, shops, products } = await setup();
  const group = (
    await pg.query<{ id: string }>(
      `insert into catalogue.product_groups (name, category, brand, option_names)
       values ('Acme TMT', 'steel', 'acme', '{Diameter}') returning id`,
    )
  ).rows[0]!.id;
  const option = async (code: string, diameter: string, isActive = true) =>
    pg.query(
      `insert into catalogue.skus (sku_code, name, brand, category, unit, group_id, option_values, is_active)
       values ($1, $1, 'acme', 'steel', 'kg', $2, $3, $4)`,
      [code, group, JSON.stringify({ Diameter: diameter }), isActive],
    );
  await option('TMT-12', '12 mm');
  await option('TMT-8', '8 mm');
  await option('TMT-10', '10 mm');
  await option('TMT-32', '32 mm', false);

  const { group: found } = await shops.productOptions('TMT-12');

  assert.equal(found?.name, 'Acme TMT');
  assert.deepEqual(found?.optionNames, ['Diameter']);
  assert.deepEqual(
    found?.options.map((each) => each.values.Diameter),
    ['8 mm', '10 mm', '12 mm'],
  );
  assert.deepEqual(await shops.productOptions(products.cement.skuCode), { group: null });
});

test('the catalogue names each option’s product, its option count and range, sizes side by side', async () => {
  const { pg, orders, sellers } = await setup();
  const group = (
    await pg.query<{ id: string }>(
      `insert into catalogue.product_groups (name, category, brand, option_names)
       values ('Acme TMT', 'steel', 'acme', '{Diameter}') returning id`,
    )
  ).rows[0]!.id;
  const option = async (code: string, diameter: string, isActive = true) =>
    (
      await pg.query<{ id: string }>(
        `insert into catalogue.skus (sku_code, name, brand, category, unit, group_id, option_values, is_active, gst_rate_bp)
         values ($1, $1, 'acme', 'steel', 'kg', $2, $3, $4, 1800) returning id`,
        [code, group, JSON.stringify({ Diameter: diameter }), isActive],
      )
    ).rows[0]!.id;
  const eight = await option('SKU-TMT-A8', '8 mm');
  await option('SKU-TMT-Z12', '12 mm');
  await option('SKU-TMT-X32', '32 mm', false);
  await pg.query(
    `insert into catalogue.offers (sku_id, seller_id, price_paise) values ($1, $2, 8000), ($1, $3, 9000)`,
    [eight, sellers.basaveshwar.id, sellers.hubli.id],
  );

  const { items, total, cardTotal } = await orders.catalogue({ pincode: HERE, category: 'steel' });

  // SKU-2 and the two live sizes are three products, but two cards.
  assert.equal(total, 3);
  assert.equal(cardTotal, 2);
  const codes = [...new Set(items.map((item) => item.skuCode))];
  // The two live options sit next to each other, the one nobody sells too.
  const at = codes.indexOf('SKU-TMT-A8');
  assert.equal(codes[at + 1], 'SKU-TMT-Z12');
  const eightRow = items.find((item) => item.skuCode === 'SKU-TMT-A8');
  // ₹80 and ₹90 with 18% GST: ₹94.40 to ₹106.20, rounded out to ₹94 – ₹107.
  assert.deepEqual(eightRow?.group, {
    id: group,
    name: 'Acme TMT',
    optionCount: 2,
    priceRange: { lowPaise: 9400, highPaise: 10700 },
  });
  assert.equal(items.find((item) => item.skuCode === 'SKU-2')?.group, null);
});

test('the catalogue carries one price range per product across its sellers', async () => {
  const { orders } = await setup();

  const { items } = await orders.catalogue({ pincode: HERE, code: 'SKU-1' });

  assert.ok(items.length >= 2, 'one row per seller');
  for (const row of items) {
    // ₹365 and ₹405, each with 18% GST: ₹430.70 and ₹477.90.
    assert.deepEqual(row.priceRange, { lowPaise: 43000, highPaise: 48000 });
  }
});

test('an enquiry reaches exactly the sellers picked, with a notification each', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user('Asha Patil');

  const result = await enquiries.send(buyer, {
    pincode: HERE,
    sellerIds: [sellers.basaveshwar.id, sellers.hubli.id],
    skuCode: products.cement.skuCode,
    quantity: 50,
    message: 'Need it this week',
  });

  assert.deepEqual(result.sentTo.map((seller) => seller.businessName).sort(), [
    'Hubli Building Mart',
    'Sri Basaveshwar Traders',
  ]);
  assert.deepEqual(result.alreadySent, []);

  const notices = await pg.query<{ user_id: string; body: string }>(
    `select user_id, body from notifications.notifications where kind = 'material_enquiry_received'`,
  );
  assert.deepEqual(
    notices.rows.map((row) => row.user_id).sort(),
    [sellers.basaveshwar.userId, sellers.hubli.userId].sort(),
  );
  for (const row of notices.rows) {
    assert.equal(row.body.includes('Asha'), false, 'no buyer name on a lock screen');
    assert.equal(row.body.includes('+91'), false, 'no buyer phone on a lock screen');
  }
});

test('each seller sees only their own enquiries, with the buyer to call back', async () => {
  const { user, sellers, products, enquiries } = await setup();
  const buyer = await user('Asha Patil');
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id], skuCode: products.cement.skuCode, quantity: 50 });

  const mine = await enquiries.listForSeller(sellers.basaveshwar.id, {});
  assert.equal(mine.total, 1);
  assert.equal(mine.newCount, 1);
  assert.equal(mine.items[0]?.buyerName, 'Asha Patil');
  assert.match(mine.items[0]?.buyerPhone ?? '', /^\+91\d{10}$/);
  assert.equal(mine.items[0]?.productName, 'Product 1');
  assert.equal(mine.items[0]?.quantity, 50);

  const theirs = await enquiries.listForSeller(sellers.hubli.id, {});
  assert.equal(theirs.total, 0);
});

test('asking the same seller about the same product again is skipped, then refused', async () => {
  const { user, sellers, products, enquiries } = await setup();
  const buyer = await user();
  const ask = (sellerIds: string[]) =>
    enquiries.send(buyer, { pincode: HERE, sellerIds, skuCode: products.cement.skuCode });

  await ask([sellers.basaveshwar.id]);
  const second = await ask([sellers.basaveshwar.id, sellers.hubli.id]);
  assert.deepEqual(second.sentTo.map((seller) => seller.businessName), ['Hubli Building Mart']);
  assert.deepEqual(second.alreadySent.map((seller) => seller.businessName), ['Sri Basaveshwar Traders']);

  await assert.rejects(ask([sellers.basaveshwar.id, sellers.hubli.id]), { code: 'ENQUIRY_ALREADY_SENT' });
});

test('an enquiry cannot go to a seller who does not sell it here', async () => {
  const { user, sellers, products, enquiries } = await setup();
  const buyer = await user();
  const ask = (sellerIds: string[], skuCode?: string) => enquiries.send(buyer, { pincode: HERE, sellerIds, skuCode });

  await assert.rejects(ask([sellers.hubli.id], products.steel.skuCode), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(ask([sellers.elsewhere.id], products.cement.skuCode), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(ask([sellers.suspended.id], products.cement.skuCode), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(ask([sellers.hubli.id], 'NO-SUCH-SKU'), { code: 'PRODUCT_NOT_FOUND' });
  await assert.rejects(
    enquiries.send(sellers.hubli.userId, { pincode: HERE, sellerIds: [sellers.hubli.id] }),
    { code: 'OWN_SHOP' },
  );
});

test('a general enquiry from a seller card is once per seller too', async () => {
  const { user, sellers, enquiries } = await setup();
  const buyer = await user();

  const first = await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });
  assert.equal(first.sentTo.length, 1);
  await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }), {
    code: 'ENQUIRY_ALREADY_SENT',
  });
});

test('a buyer can send at most 20 seller enquiries a day', async () => {
  const { pg, user, sellers, enquiries } = await setup();
  const buyer = await user();
  // Twenty separate sends: rows of one send share a time and count once.
  for (let index = 0; index < 20; index += 1) {
    await pg.query(
      `insert into orders.material_enquiries (user_id, seller_id, sku_code, pincode, created_at)
       values ($1, $2, $3, $4, now() - make_interval(mins => $5))`,
      [buyer, sellers.basaveshwar.id, `EARLIER-${index}`, HERE, index + 1],
    );
  }

  await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }), {
    code: 'ENQUIRY_DAILY_LIMIT',
  });
});

test('a seller marks an enquiry, and cannot touch another seller’s', async () => {
  const { user, sellers, enquiries } = await setup();
  const buyer = await user();
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id] });
  const [enquiry] = (await enquiries.listForSeller(sellers.basaveshwar.id, {})).items;
  assert.ok(enquiry);

  await assert.rejects(enquiries.setStatus(sellers.hubli.id, enquiry.id, { status: 'called' }), {
    code: 'ENQUIRY_NOT_FOUND',
  });
  const called = await enquiries.setStatus(sellers.basaveshwar.id, enquiry.id, { status: 'called' });
  assert.equal(called.status, 'called');
  assert.equal((await enquiries.listForSeller(sellers.basaveshwar.id, { status: 'new' })).total, 0);
  await assert.rejects(enquiries.setStatus(sellers.basaveshwar.id, enquiry.id, { status: 'lost' }), {
    code: 'INVALID_STATUS',
  });
});

test('a buyer reads their own enquiries, one per press of Send, with every shop asked', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user('Asha');
  const other = await user('Ravi');
  const both = [sellers.hubli.id, sellers.basaveshwar.id];
  await pg.query(`update catalogue.skus set image_url = 'https://img.example.test/c.jpg' where id = $1`, [
    products.cement.id,
  ]);

  await enquiries.send(buyer, {
    pincode: HERE,
    sellerIds: both,
    skuCode: products.cement.skuCode,
    quantity: 40,
    message: 'Call after six',
  });
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });
  await enquiries.send(other, { pincode: HERE, sellerIds: both });
  // The shop's own note on it is not the buyer's to read.
  await pg.query(`update orders.material_enquiries set status = 'called'`);

  const page = await enquiries.listMine(buyer, {});
  assert.deepEqual([page.total, page.page, page.limit, page.items.length], [2, 1, 20, 2]);
  const [general, cement] = page.items;
  assert.deepEqual(
    [general!.skuCode, general!.productName, general!.imageUrl, general!.quantity, general!.message],
    [null, null, null, null, null],
  );
  assert.deepEqual(general!.sellers, [{ sellerId: sellers.hubli.id, businessName: 'Hubli Building Mart' }]);
  assert.deepEqual(
    [cement!.skuCode, cement!.productName, cement!.unit, cement!.quantity, cement!.pincode, cement!.message],
    [products.cement.skuCode, 'Product 1', 'bag', 40, HERE, 'Call after six'],
  );
  assert.equal(cement!.imageUrl, 'https://img.example.test/c.jpg');
  assert.deepEqual(
    cement!.sellers.map((seller) => seller.businessName),
    ['Hubli Building Mart', 'Sri Basaveshwar Traders'],
  );
  const ids = await pg.query<{ id: string }>(
    `select min(id::text) as id from orders.material_enquiries where user_id = $1 group by created_at order by created_at desc`,
    [buyer],
  );
  assert.deepEqual(page.items.map((item) => item.id), ids.rows.map((row) => row.id));
  assert.doesNotMatch(JSON.stringify(page), /phone|status|buyer|\+91/);

  // Pages count sends, not rows.
  const second = await enquiries.listMine(buyer, { page: '2', limit: '1' });
  assert.deepEqual([second.total, second.items.map((item) => item.id)], [2, [cement!.id]]);
  assert.deepEqual((await enquiries.listMine(buyer, { page: '9' })).total, 2);
  assert.equal((await enquiries.listMine(buyer, { limit: '999' })).limit, 50);

  await pg.query(`update catalogue.skus set is_active = false where id = $1`, [products.cement.id]);
  assert.equal((await enquiries.listMine(buyer, {})).items[1]!.imageUrl, null);
});

test("deleting a buyer's account deletes the enquiries they sent", async () => {
  const { db, user, sellers, enquiries } = await setup();
  const buyer = await user();
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });

  await eraseOrdersAccount(db as never, buyer);

  assert.equal((await enquiries.listForSeller(sellers.hubli.id, {})).total, 0);
});

test('a price range keeps the products some seller here prices within it, with GST', async () => {
  const { orders } = await setup();

  // With 18% GST: cement from ₹430.70, steel ₹92.04, tiles ₹64.90, sand ₹1,062.
  const { items, cardTotal } = await orders.catalogue({ pincode: HERE, minPrice: '9000', maxPrice: '45000' });

  assert.deepEqual([...new Set(items.map((item) => item.skuCode))].sort(), ['SKU-1', 'SKU-2']);
  assert.equal(cardTotal, 2);
  await assert.rejects(orders.catalogue({ pincode: HERE, minPrice: '9.5' }), { code: 'INVALID_FILTER' });
});

test('categories and brands come with how many cards each would show, ignoring their own filter', async () => {
  const { pg, orders } = await setup();
  await pg.exec(`insert into catalogue.brands (slug, name) values ('rival', 'Rival') on conflict do nothing`);
  await pg.query(
    `insert into catalogue.skus (sku_code, name, brand, category, unit) values ('SKU-R', 'Rival Cement', 'rival', 'cement', 'bag')`,
  );

  const facets = await orders.catalogueFacets({ pincode: HERE, category: 'cement' });

  // Choosing cement still lists the other categories, each with its count.
  const counts = Object.fromEntries(facets.categories.map((category) => [category.slug, category.count]));
  assert.equal(counts.cement, 2);
  assert.equal(counts.steel, 1);
  // Brands are counted inside cement, most products first.
  assert.deepEqual(
    facets.brands.map((brand) => [brand.slug, brand.count]),
    [
      ['acme', 1],
      ['rival', 1],
    ],
  );
  // Ticking a brand does not zero the others.
  const ticked = await orders.catalogueFacets({ pincode: HERE, category: 'cement', brand: 'rival' });
  assert.equal(ticked.brands.find((brand) => brand.slug === 'acme')?.count, 1);
  assert.equal(ticked.categories.find((category) => category.slug === 'cement')?.count, 1);
  // Every brand across the catalogue, when asked.
  const all = await orders.catalogueFacets({ pincode: HERE, category: 'cement', allBrands: 'true' });
  assert.equal(all.brands.find((brand) => brand.slug === 'acme')?.count, 4);
});

test('the sellers who serve here are a filter, each counted under the other filters', async (t) => {
  ordering(t, 'true');
  const { orders, sellers } = await setup();

  // Only sellers open here with a rate: not the suspended one, the unready one or one elsewhere.
  const facets = await orders.catalogueFacets({ pincode: HERE });
  assert.deepEqual(
    facets.sellers.map((seller) => [seller.name, seller.count]),
    [
      ['Sri Basaveshwar Traders', 4],
      ['Hubli Building Mart', 1],
    ],
  );
  // Inside cement both sell one product; ticking one seller keeps the other's count.
  const ticked = await orders.catalogueFacets({ pincode: HERE, category: 'cement', seller: sellers.hubli.id });
  assert.deepEqual(
    ticked.sellers.map((seller) => [seller.name, seller.count]),
    [
      ['Hubli Building Mart', 1],
      ['Sri Basaveshwar Traders', 1],
    ],
  );
  // The shelf keeps only what the ticked seller sells here.
  const { items } = await orders.catalogue({ pincode: HERE, seller: sellers.hubli.id });
  assert.deepEqual([...new Set(items.map((item) => item.skuCode))], ['SKU-1']);
  await assert.rejects(orders.catalogue({ pincode: HERE, seller: 'not-an-id' }), { code: 'INVALID_FILTER' });
});

test('while ordering is off, an approved shop with no commission is listed, searched and reachable', async (t) => {
  ordering(t, undefined);
  const { shops, orders, sellers, products } = await setup();

  const near = (await shops.sellersNearby({ pincode: HERE })).items.map((seller) => seller.businessName);
  assert.deepEqual(near.sort(), ['Hubli Building Mart', 'No Rate Yet', 'Sri Basaveshwar Traders']);

  assert.equal((await shops.sellerShop(sellers.unready.id, { pincode: HERE })).seller.businessName, 'No Rate Yet');
  const stocking = (await shops.sellersStocking(products.cement.skuCode, { pincode: HERE })).items;
  assert.ok(stocking.some((seller) => seller.businessName === 'No Rate Yet'));
  const facets = await orders.catalogueFacets({ pincode: HERE });
  assert.ok(facets.sellers.some((seller) => seller.name === 'No Rate Yet'));

  await assert.rejects(shops.sellerShop(sellers.suspended.id, { pincode: HERE }), { code: 'SELLER_NOT_HERE' });
  await assert.rejects(shops.sellerShop(sellers.elsewhere.id, { pincode: HERE }), { code: 'SELLER_NOT_HERE' });
  assert.equal(near.includes('Suspended Supplies'), false);
  assert.equal(near.includes('Elsewhere Traders'), false);
});

test('while ordering is on, a shop with no commission is still hidden', async (t) => {
  ordering(t, 'true');
  const { shops, sellers, products } = await setup();

  const near = (await shops.sellersNearby({ pincode: HERE })).items.map((seller) => seller.businessName);
  assert.equal(near.includes('No Rate Yet'), false);
  await assert.rejects(shops.sellerShop(sellers.unready.id, { pincode: HERE }), { code: 'SELLER_NOT_HERE' });
  const stocking = (await shops.sellersStocking(products.cement.skuCode, { pincode: HERE })).items;
  assert.equal(stocking.some((seller) => seller.businessName === 'No Rate Yet'), false);
});

test('an order against a shop with no commission is refused, whatever the switch says', async (t) => {
  ordering(t, undefined);
  const { pg, orders, sellers, products } = await setup();
  const [row] = (
    await pg.query<{ id: string }>(`select id from catalogue.offers where seller_id = $1 and sku_id = $2`, [
      sellers.unready.id,
      products.cement.id,
    ])
  ).rows;
  const buyer = (
    await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800099999') returning id`)
  ).rows[0]!.id;

  await assert.rejects(
    orders.place(
      {
        items: [{ offerId: row!.id, quantity: 1 }],
        deliveryName: 'Asha Rao',
        deliveryPhone: '9800000001',
        deliveryPincode: HERE,
        deliveryAddress: 'Plot 4, Vidyanagar, Dharwad',
        deliverySlot: 'Tomorrow 9am-12pm',
      },
      buyer,
    ),
    { code: 'SELLER_NOT_READY' },
  );
  const placed = await pg.query(`select 1 from orders.orders`);
  assert.equal(placed.rows.length, 0);
});

test('the sitemap lists every live product, with or without a seller, and nothing else about it', async () => {
  const { pg, orders, products } = await setup();
  await pg.query(`update catalogue.skus set is_active = false where id = $1`, [products.sand.id]);
  await pg.query(`update catalogue.skus set updated_at = now() + interval '1 hour' where id = $1`, [products.tiles.id]);
  const live = (await pg.query<{ count: number }>(`select count(*)::int as count from catalogue.skus where is_active`)).rows[0]!.count;

  const { products: listed } = await orders.sitemap();

  assert.equal(listed.length, live);
  assert.equal(listed[0]?.skuCode, products.tiles.skuCode);
  assert.ok(!listed.some((row) => row.skuCode === products.sand.skuCode));
  assert.deepEqual(Object.keys(listed[0]!), ['skuCode', 'updatedAt']);
  assert.ok(listed.every((row) => !Number.isNaN(Date.parse(row.updatedAt))));
});

type Setup = Awaited<ReturnType<typeof setup>>;

const block = (pg: Setup['pg'], blocker: string, blocked: string, place: string) =>
  pg.query(`insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place) values ($1,$2,'x',$3)`, [
    blocker,
    blocked,
    place,
  ]);

const sentCounts = async (pg: Setup['pg']) =>
  (
    await pg.query<{ enquiries: number; notices: number }>(
      `select (select count(*)::int from orders.material_enquiries) as enquiries,
              (select count(*)::int from notifications.notifications) as notices`,
    )
  ).rows[0];

/** What a blocked pair gets: word for word the answer for a seller who is not there. */
const NOT_HERE = {
  code: 'SELLER_NOT_HERE',
  message: 'One of these sellers can’t take this enquiry. Please pick again.',
};

for (const place of ['contact', 'board', 'board_phone', 'response']) {
  test(`a seller's ${place} block answers like a seller who is not there`, async () => {
    const { pg, user, sellers, enquiries } = await setup();
    const buyer = await user('Asha');
    await block(pg, sellers.hubli.userId, buyer, place);

    await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }), NOT_HERE);
    await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.elsewhere.id] }), NOT_HERE);
    assert.deepEqual(await sentCounts(pg), { enquiries: 0, notices: 0 });
  });
}

test("a buyer's contact block of a seller stops the enquiry; a board block does not", async () => {
  const { pg, user, sellers, enquiries } = await setup();
  const buyer = await user('Asha');
  await block(pg, buyer, sellers.hubli.userId, 'contact');
  await block(pg, buyer, sellers.basaveshwar.userId, 'board');

  await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }), NOT_HERE);
  const sent = await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id] });
  assert.equal(sent.sentTo.length, 1);
});

test('one blocked seller out of three: nothing is sent to anyone', async () => {
  const { pg, user, sellers, seller, offer, products, enquiries } = await setup();
  const third = await seller('Third Traders');
  await offer(third.id, products.cement.id);
  const buyer = await user('Asha');
  await block(pg, third.userId, buyer, 'contact');

  await assert.rejects(
    enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id, sellers.hubli.id, third.id] }),
    NOT_HERE,
  );
  assert.deepEqual(await sentCounts(pg), { enquiries: 0, notices: 0 });
});

test('five sellers are looked up in one call', async () => {
  const { user, sellers, seller, offer, products, repository, notifications, blocks } = await setup();
  const all = [sellers.basaveshwar, sellers.hubli];
  for (const name of ['Third', 'Fourth', 'Fifth']) {
    const next = await seller(`${name} Traders`);
    await offer(next.id, products.cement.id);
    all.push(next);
  }
  const asked: string[][] = [];
  const enquiries = new MaterialEnquiriesService(repository, notifications, (buyer, sellerUsers) => {
    asked.push(sellerUsers);
    return blocks.enquiryBlocked(buyer, sellerUsers);
  });

  await enquiries.send(await user('Asha'), { pincode: HERE, sellerIds: all.map((s) => s.id) });

  assert.equal(asked.length, 1);
  assert.deepEqual([...(asked[0] ?? [])].sort(), all.map((s) => s.userId).sort());
});

test('asking again about an enquiry sent before a block answers as it did', async () => {
  const { pg, user, sellers, enquiries } = await setup();
  const buyer = await user('Asha');
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });
  await block(pg, sellers.hubli.userId, buyer, 'contact');

  await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }), {
    code: 'ENQUIRY_ALREADY_SENT',
  });
});

test('a list says only that a shop is unavailable once it has blocked a buyer who asked it before', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user('Asha');
  const code = products.cement.skuCode;
  const list = (sellerId: string) =>
    enquiries.sendList(buyer, { pincode: HERE, sellerIds: [sellerId], items: [{ skuCode: code }] });
  await list(sellers.hubli.id);
  await list(sellers.basaveshwar.id);
  await block(pg, sellers.hubli.userId, buyer, 'contact');
  await pg.query(`update identity.sellers set status = 'suspended' where id = $1`, [sellers.basaveshwar.id]);

  for (const { id } of [sellers.hubli, sellers.basaveshwar]) {
    assert.deepEqual(await list(id), { shops: [], unavailable: [id], soldByNone: [code] });
  }
});

/** Makes everything already sent look `days` old. */
const age = (pg: Setup['pg'], days: number) =>
  pg.query(`update orders.material_enquiries set created_at = created_at - make_interval(days => $1)`, [days]);

/** One earlier send to one shop, `rows` products long, `minutes` ago. */
const earlier = (pg: Setup['pg'], buyer: string, sellerId: string, rows: number, minutes: number) =>
  pg.query(
    `insert into orders.material_enquiries (user_id, seller_id, sku_code, pincode, created_at)
     select $1, $2, 'EARLIER-' || $4::int || '-' || n, $5, now() - make_interval(mins => $4::int)
     from generate_series(1, $3::int) n`,
    [buyer, sellerId, rows, minutes, HERE],
  );

/** Shops that all sell the same `size` products. */
async function shopsAndItems({ pg, seller, offer, products }: Setup, shops: number, size: number) {
  const codes = [products.cement.skuCode];
  const ids = [products.cement.id];
  for (let index = 1; index < size; index += 1) {
    const extra = await makeProduct(index);
    codes.push(extra.skuCode);
    ids.push(extra.id);
  }
  const sellerIds: string[] = [];
  for (let index = 0; index < shops; index += 1) {
    const next = await seller(`Bulk ${index} Traders`);
    for (const id of ids) await offer(next.id, id);
    sellerIds.push(next.id);
  }
  return { sellerIds, items: codes.map((skuCode) => ({ skuCode })) };

  async function makeProduct(index: number) {
    const skuCode = `BULK-${index}`;
    const { rows } = await pg.query<{ id: string }>(
      `insert into catalogue.skus (sku_code, name, brand, category, unit)
       values ($1, $1, 'acme', 'cement', 'bag') returning id`,
      [skuCode],
    );
    return { skuCode, id: rows[0]!.id };
  }
}

test('a list reaches each shop with only what it sells, under one time, named by the server', async () => {
  const { pg, user, sellers, products, offer, enquiries } = await setup();
  const buyer = await user('Asha Patil');
  await pg.query(`update catalogue.skus set is_active = false where id = $1`, [products.sand.id]);
  const { cement, steel, sand } = products;

  // Hubli has stopped selling steel, which is still listed.
  await offer(sellers.hubli.id, steel.id);
  await pg.query(`update catalogue.offers set is_active = false where seller_id = $1 and sku_id = $2`, [
    sellers.hubli.id,
    steel.id,
  ]);

  const result = await enquiries.sendList(buyer, {
    pincode: HERE,
    sellerIds: [sellers.basaveshwar.id, sellers.hubli.id],
    items: [
      { skuCode: cement.skuCode, quantity: 50 },
      { skuCode: steel.skuCode },
      { skuCode: sand.skuCode },
      { skuCode: 'NO-SUCH-SKU' },
      { skuCode: cement.skuCode, quantity: 9 },
    ],
    message: ' Need it this week ',
  });

  assert.deepEqual(result, {
    shops: [
      {
        sellerId: sellers.basaveshwar.id,
        businessName: 'Sri Basaveshwar Traders',
        sent: [cement.skuCode, steel.skuCode],
        alreadyAsked: [],
      },
      { sellerId: sellers.hubli.id, businessName: 'Hubli Building Mart', sent: [cement.skuCode], alreadyAsked: [] },
    ],
    unavailable: [],
    soldByNone: [sand.skuCode, 'NO-SUCH-SKU'],
  });

  const { rows } = await pg.query<{ product_name: string; unit: string; quantity: number | null; message: string }>(
    `select product_name, unit, quantity, message from orders.material_enquiries order by product_name, seller_id`,
  );
  assert.deepEqual(
    rows.map((row) => [row.product_name, row.unit, row.quantity, row.message]),
    [
      ['Product 1', 'bag', 9, 'Need it this week'],
      ['Product 1', 'bag', 9, 'Need it this week'],
      ['Product 2', 'bag', null, 'Need it this week'],
    ],
  );
  const times = await pg.query(`select distinct created_at::text from orders.material_enquiries`);
  assert.equal(times.rows.length, 1);

  const notices = await pg.query<{ user_id: string; body: string }>(
    `select user_id, body from notifications.notifications where kind = 'material_enquiry_received'`,
  );
  assert.deepEqual(
    new Map(notices.rows.map((row) => [row.user_id, row.body])),
    new Map([
      [
        sellers.basaveshwar.userId,
        'A buyer near 580020 asked about Product 1 and 1 more. Call them back from your enquiries page.',
      ],
      [sellers.hubli.userId, 'A buyer near 580020 asked about Product 1. Call them back from your enquiries page.'],
    ]),
  );
});

test('a shop that cannot take a list is skipped, every kind alike, and the rest are sent', async () => {
  const { pg, sellers, seller, offer, products, enquiries } = await setup();
  const own = await seller('My Own Shop');
  await offer(own.id, products.cement.id);
  const bare = await seller('Sells Nothing Listed');
  await offer(bare.id, products.tiles.id);
  const buyer = own.userId;
  await block(pg, sellers.basaveshwar.userId, buyer, 'contact');
  const madeUp = '6f1c2a54-1d1e-4a37-9b55-0c8f7d3e2a10';
  const skipped = [sellers.basaveshwar.id, sellers.suspended.id, own.id, madeUp];
  const items = [{ skuCode: products.cement.skuCode }];

  const result = await enquiries.sendList(buyer, { pincode: HERE, sellerIds: [...skipped, bare.id], items });

  assert.deepEqual(result, {
    shops: [{ sellerId: bare.id, businessName: 'Sells Nothing Listed', sent: [], alreadyAsked: [] }],
    unavailable: skipped,
    soldByNone: [products.cement.skuCode],
  });
  assert.deepEqual(await sentCounts(pg), { enquiries: 0, notices: 0 });

  const none = await enquiries.sendList(buyer, { pincode: HERE, sellerIds: skipped, items });
  assert.deepEqual(none, { shops: [], unavailable: skipped, soldByNone: [products.cement.skuCode] });
  assert.deepEqual(await sentCounts(pg), { enquiries: 0, notices: 0 });

  const mixed = await enquiries.sendList(buyer, {
    pincode: HERE,
    sellerIds: [sellers.elsewhere.id, sellers.hubli.id],
    items,
  });
  assert.deepEqual(mixed.unavailable, [sellers.elsewhere.id]);
  assert.deepEqual(mixed.shops[0]?.sent, [products.cement.skuCode]);
});

test('the same product may be asked of the same shop again after 7 days, not before', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user();
  const { cement, steel } = products;
  const general = () => enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });
  const single = () =>
    enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id], skuCode: cement.skuCode });
  const list = (skuCodes: string[]) =>
    enquiries.sendList(buyer, {
      pincode: HERE,
      sellerIds: [sellers.basaveshwar.id],
      items: skuCodes.map((skuCode) => ({ skuCode })),
    });

  await general();
  await single();
  await list([cement.skuCode]);
  await age(pg, 6);
  const { notices } = await sentCounts(pg);

  const refusal = {
    code: 'ENQUIRY_ALREADY_SENT',
    message: 'You have already asked these sellers about this. You can ask again after 7 days.',
  };
  await assert.rejects(general(), refusal);
  await assert.rejects(single(), refusal);
  assert.deepEqual((await list([cement.skuCode])).shops[0], {
    sellerId: sellers.basaveshwar.id,
    businessName: 'Sri Basaveshwar Traders',
    sent: [],
    alreadyAsked: [cement.skuCode],
  });
  const added = await list([cement.skuCode, steel.skuCode]);
  assert.deepEqual([added.shops[0]?.sent, added.shops[0]?.alreadyAsked], [[steel.skuCode], [cement.skuCode]]);

  await age(pg, 2);
  assert.equal((await general()).sentTo.length, 1);
  assert.equal((await single()).sentTo.length, 1);
  assert.deepEqual((await list([cement.skuCode])).shops[0]?.sent, [cement.skuCode]);
  // One for the steel added at 6 days, and one for each of the three asked again: the shop hears anew.
  assert.equal((await sentCounts(pg)).notices, notices + 4);
});

test('a shop id typed in capitals is still the same shop', async () => {
  const { user, sellers, enquiries } = await setup();
  const buyer = await user();
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });

  await assert.rejects(enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id.toUpperCase()] }), {
    code: 'ENQUIRY_ALREADY_SENT',
  });
});

const LIMIT = {
  code: 'ENQUIRY_DAILY_LIMIT',
  message: 'You can ask 20 shops a day, and you have reached that. Try again tomorrow.',
};

test('a buyer can reach 20 shops a day, counted once per shop per send', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user();
  for (let index = 1; index <= 18; index += 1) await earlier(pg, buyer, sellers.basaveshwar.id, 3, index);
  const items = [{ skuCode: products.cement.skuCode }];
  const list = () =>
    enquiries.sendList(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id, sellers.hubli.id], items });

  assert.equal((await list()).shops.flatMap((shop) => shop.sent).length, 2);
  await assert.rejects(
    enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] }),
    LIMIT,
  );
  // Nothing new to send is not a refusal, even at the limit.
  assert.deepEqual((await list()).shops.flatMap((shop) => shop.sent), []);
});

test('a buyer can send 200 product lines a day, and no more', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const buyer = await user();
  await earlier(pg, buyer, sellers.basaveshwar.id, 198, 5);
  const send = (skuCodes: string[]) =>
    enquiries.sendList(buyer, {
      pincode: HERE,
      sellerIds: [sellers.basaveshwar.id],
      items: skuCodes.map((skuCode) => ({ skuCode })),
    });
  const { cement, steel, tiles } = products;

  await assert.rejects(send([cement.skuCode, steel.skuCode, tiles.skuCode]), LIMIT);
  assert.equal((await send([cement.skuCode, steel.skuCode])).shops[0]?.sent.length, 2);
  await assert.rejects(send([tiles.skuCode]), LIMIT);
});

test('what was sent more than 24 hours ago no longer counts towards the day', async () => {
  const { pg, user, sellers, enquiries } = await setup();
  const buyer = await user();
  // Both limits in full, all of it just over a day old.
  for (let index = 1; index <= 20; index += 1) {
    await earlier(pg, buyer, sellers.basaveshwar.id, 10, 24 * 60 + index);
  }

  const sent = await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });

  assert.equal(sent.sentTo.length, 1);
});

test('20 products to 5 shops use 5 of the day’s 20, and the buyer reads every item across pages', async () => {
  const world = await setup();
  const { pg, user, sellers, enquiries } = world;
  const buyer = await user();
  const { sellerIds, items } = await shopsAndItems(world, 5, 20);
  await enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.hubli.id] });
  await age(pg, 2);

  await enquiries.sendList(buyer, { pincode: HERE, sellerIds, items });

  for (let index = 1; index <= 15; index += 1) await earlier(pg, buyer, sellers.basaveshwar.id, 1, index);
  await assert.rejects(
    enquiries.send(buyer, { pincode: HERE, sellerIds: [sellers.basaveshwar.id] }),
    LIMIT,
  );
  await pg.query(`delete from orders.material_enquiries where sku_code like 'EARLIER-%'`);

  assert.equal((await enquiries.listMine(buyer, {})).total, 21);
  for (const limit of [1, 2]) {
    const seen: string[] = [];
    for (let page = 1; ; page += 1) {
      const result = await enquiries.listMine(buyer, { page, limit });
      seen.push(...result.items.map((item) => item.id));
      if (page * limit >= result.total) break;
    }
    assert.equal(new Set(seen).size, 21, `limit ${limit}`);
  }
});

test('the shop’s page, counts and marking go by send, and touch nobody else’s', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const asha = await user('Asha');
  const ravi = await user('Ravi');
  const { cement, steel, tiles } = products;
  const both = [sellers.basaveshwar.id, sellers.hubli.id];
  const list = (buyer: string, skuCodes: string[]) =>
    enquiries.sendList(buyer, { pincode: HERE, sellerIds: both, items: skuCodes.map((skuCode) => ({ skuCode })) });
  await list(asha, [steel.skuCode]);
  await age(pg, 1);
  await list(asha, [cement.skuCode, tiles.skuCode]);
  await age(pg, 1);
  await list(ravi, [cement.skuCode, steel.skuCode, tiles.skuCode]);

  const page = (number: number) => enquiries.listForSeller(sellers.basaveshwar.id, { page: number, limit: 1 });
  const [first, second, third] = [await page(1), await page(2), await page(3)];
  assert.deepEqual(
    [first, second, third].map((result) => [result.items.length, result.total, result.newCount]),
    [
      [3, 3, 3],
      [2, 3, 3],
      [1, 3, 3],
    ],
  );
  assert.deepEqual(
    [...first.items, ...second.items, ...third.items].map((item) => item.buyerName),
    ['Ravi', 'Ravi', 'Ravi', 'Asha', 'Asha', 'Asha'],
  );

  const named = second.items[1]!;
  const called = await enquiries.setStatus(sellers.basaveshwar.id, named.id, { status: 'called' });
  assert.equal(called.id, named.id);
  assert.equal(called.status, 'called');
  const { rows } = await pg.query<{ id: string }>(
    `select id from orders.material_enquiries where status = 'called' order by id`,
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    second.items.map((item) => item.id).sort(),
  );
  const done = await enquiries.listForSeller(sellers.basaveshwar.id, { status: 'called' });
  assert.deepEqual([done.items.length, done.total, done.newCount], [2, 1, 2]);
  await assert.rejects(enquiries.setStatus(sellers.hubli.id, named.id, { status: 'closed' }), {
    code: 'ENQUIRY_NOT_FOUND',
  });

  const waiting = await enquiries.newBySeller();
  assert.equal(waiting.get(sellers.basaveshwar.id)?.total, 2);
  // Hubli sells only cement: one line in each of the two sends that reached it.
  assert.equal(waiting.get(sellers.hubli.id)?.total, 2);
});

test('two buyers who send at the same instant are still two sends', async () => {
  const { pg, user, sellers, products, enquiries } = await setup();
  const shop = sellers.basaveshwar.id;
  const items = [{ skuCode: products.cement.skuCode }];
  for (const name of ['Asha', 'Ravi']) {
    await enquiries.sendList(await user(name), { pincode: HERE, sellerIds: [shop], items });
  }
  await pg.exec(`update orders.material_enquiries set created_at = now()`);

  const pages = [
    await enquiries.listForSeller(shop, { page: 1, limit: 1 }),
    await enquiries.listForSeller(shop, { page: 2, limit: 1 }),
  ];
  assert.deepEqual(
    pages.map((page) => [page.items.length, page.total, page.newCount]),
    [
      [1, 2, 2],
      [1, 2, 2],
    ],
  );
  const rows = pages.flatMap((page) => page.items);
  assert.deepEqual(rows.map((row) => row.buyerName).sort(), ['Asha', 'Ravi']);
  assert.equal((await enquiries.newBySeller()).get(shop)?.total, 2);

  await enquiries.setStatus(shop, rows[0]!.id, { status: 'called' });
  const waiting = await enquiries.listForSeller(shop, { status: 'new' });
  assert.deepEqual(
    waiting.items.map((row) => row.id),
    [rows[1]!.id],
  );
});

test('a list costs the same number of statements for 2 products as for 15', async () => {
  const world = await setup();
  const { pg, user, notifications, blocks } = world;
  const { sellerIds, items } = await shopsAndItems(world, 2, 15);
  let statements = 0;
  const logged = drizzle(pg, { logger: { logQuery: () => void (statements += 1) } });
  const enquiries = new MaterialEnquiriesService(
    new OrdersRepository(logged as never),
    notifications,
    (buyer, sellerUsers) => blocks.enquiryBlocked(buyer, sellerUsers),
  );
  const count = async (size: number) => {
    const buyer = await user();
    statements = 0;
    await enquiries.sendList(buyer, { pincode: HERE, sellerIds, items: items.slice(0, size) });
    return statements;
  };

  const few = await count(2);
  assert.ok(few > 0);
  assert.equal(await count(15), few);
});
