/**
 * Puts the dummy catalogue (demo-catalogue.ts) on the site so the team can see
 * every category and sub-category filled in before real sellers list: 134
 * invented products and 8 invented sellers who serve the chosen pincodes.
 *
 * Every dummy offer is out of stock, so nothing can be ordered, and the
 * sellers' accounts can never be signed into. Take it all off again with
 * remove-demo.ts.
 *
 * Without --yes it only says what it would add:
 *
 *   node dist/src/scripts/seed-demo.js                       # Dharwad district
 *   node dist/src/scripts/seed-demo.js --district=BELAGAVI
 *   node dist/src/scripts/seed-demo.js --pincodes=580020,580001
 *   node dist/src/scripts/seed-demo.js --yes                 # then add it
 *
 * Refuses to run twice: remove the last load first.
 */
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  DEMO_APPLICATION_PREFIX,
  DEMO_BRAND_PREFIX,
  DEMO_EXTRA_PRODUCTS,
  DEMO_PHONE_PREFIX,
  DEMO_PRODUCTS,
  DEMO_SELLERS,
  type DemoProduct,
} from './demo-catalogue.js';
import { DEMO_SKU_PREFIX } from '../modules/catalogue/demo-products.js';

type Db = Pick<NodePgDatabase, 'execute' | 'transaction'>;

export interface SeedDemoPlan {
  pincodes: string[];
  sellers: number;
  products: number;
  offers: number;
  brands: number;
}

export interface DemoArea {
  /** Pincodes to serve, as given. */
  pincodes?: string[];
  /** Or every pincode of a district, as geo.pincodes names it. */
  district?: string;
}

const rows = async <T>(db: Pick<NodePgDatabase, 'execute'>, query: ReturnType<typeof sql>) =>
  (await db.execute(query)).rows as T[];

export const demoBrandSlug = (name: string) => `${DEMO_BRAND_PREFIX}${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

/** Every dummy product with where it goes, in a fixed order so codes are stable. */
export function demoProducts(subcategoryCategory: ReadonlyMap<string, string>) {
  const list: { code: string; category: string; subcategory: string | null; product: DemoProduct }[] = [];
  const add = (category: string, subcategory: string | null, product: DemoProduct) =>
    list.push({ code: `${DEMO_SKU_PREFIX}${String(list.length + 1).padStart(3, '0')}`, category, subcategory, product });
  for (const [subcategory, products] of Object.entries(DEMO_PRODUCTS)) {
    const category = subcategoryCategory.get(subcategory);
    if (category === undefined) throw new Error(`Sub-category ${subcategory} is not in the database. Run the migrations first.`);
    for (const product of products) add(category, subcategory, product);
  }
  for (const [category, products] of Object.entries(DEMO_EXTRA_PRODUCTS)) for (const product of products) add(category, null, product);
  return list;
}

/** Which sellers stock product n: two or three of them, spread across all eight. */
const sellersOf = (n: number) => [n % DEMO_SELLERS.length, (n + 3) % DEMO_SELLERS.length, ...(n % 2 === 0 ? [(n + 5) % DEMO_SELLERS.length] : [])];

export async function seedDemo(db: Db, area: DemoArea, { commit }: { commit: boolean }): Promise<SeedDemoPlan> {
  const already = await rows<{ count: number }>(
    db,
    sql`select count(*)::int as count from catalogue.skus where sku_code like ${`${DEMO_SKU_PREFIX}%`}`,
  );
  const sellersAlready = await rows<{ count: number }>(
    db,
    sql`select count(*)::int as count from identity.users where phone like ${`${DEMO_PHONE_PREFIX}%`}`,
  );
  if ((already[0]?.count ?? 0) > 0 || (sellersAlready[0]?.count ?? 0) > 0) {
    throw new Error('The demo catalogue is already loaded. Run remove-demo first to load it again.');
  }

  const pincodes = area.pincodes?.length
    ? area.pincodes
    : (
        await rows<{ pincode: string }>(
          db,
          sql`select pincode from geo.pincodes where upper(district) = upper(${area.district ?? 'DHARWAD'}) order by pincode`,
        )
      ).map((row) => row.pincode);
  if (pincodes.length === 0) throw new Error('No pincodes to serve: name some with --pincodes or a district with --district.');
  if (pincodes.some((pincode) => !/^[1-9][0-9]{5}$/.test(pincode))) throw new Error('A pincode is six digits, not starting with 0.');

  const subcategoryCategory = new Map(
    (await rows<{ slug: string; category_slug: string }>(db, sql`select slug, category_slug from catalogue.subcategories`)).map(
      (row) => [row.slug, row.category_slug],
    ),
  );
  const categories = new Set(
    (await rows<{ slug: string }>(db, sql`select slug from catalogue.categories`)).map((row) => row.slug),
  );
  const products = demoProducts(subcategoryCategory);
  const missing = [...new Set(products.map((item) => item.category))].filter((slug) => !categories.has(slug));
  if (missing.length > 0) throw new Error(`Categories missing: ${missing.join(', ')}. Run the migrations first.`);

  const brandNames = [...new Set(products.map((item) => item.product[1]))];
  const plan: SeedDemoPlan = {
    pincodes,
    sellers: DEMO_SELLERS.length,
    products: products.length,
    offers: products.reduce((total, _item, index) => total + sellersOf(index + 1).length, 0),
    brands: brandNames.length,
  };
  if (!commit) return plan;

  await db.transaction(async (tx) => {
    for (const name of brandNames) {
      await tx.execute(
        sql`insert into catalogue.brands (slug, name) values (${demoBrandSlug(name)}, ${name}) on conflict (slug) do nothing`,
      );
    }

    const sellerIds: string[] = [];
    for (const [index, name] of DEMO_SELLERS.entries()) {
      const number = String(index + 1).padStart(2, '0');
      const [user] = await rows<{ id: string }>(
        tx,
        sql`insert into identity.users (phone, full_name) values (${`${DEMO_PHONE_PREFIX}${number}`}, ${name}) returning id`,
      );
      const [application] = await rows<{ id: string }>(
        tx,
        sql`insert into identity.seller_applications (user_id, reference_number)
            values (${user!.id}, ${`${DEMO_APPLICATION_PREFIX}${number}`}) returning id`,
      );
      // A rate of 0 so the seller can list; nothing is ever sold.
      const [seller] = await rows<{ id: string }>(
        tx,
        sql`insert into identity.sellers (user_id, application_id, business_name, commission_bp, status)
            values (${user!.id}, ${application!.id}, ${name}, 0, 'active') returning id`,
      );
      for (const pincode of pincodes) {
        await tx.execute(sql`insert into identity.seller_pincodes (seller_id, pincode) values (${seller!.id}, ${pincode})`);
      }
      sellerIds.push(seller!.id);
    }

    for (const [index, item] of products.entries()) {
      const n = index + 1;
      const [name, brand, unit, pricePaise, gstRateBp] = item.product;
      const [sku] = await rows<{ id: string }>(
        tx,
        sql`insert into catalogue.skus (sku_code, name, category, subcategory, brand, unit, gst_rate_bp)
            values (${item.code}, ${name}, ${item.category}, ${item.subcategory}, ${demoBrandSlug(brand)}, ${unit}, ${gstRateBp})
            returning id`,
      );
      for (const [k, sellerIndex] of sellersOf(n).entries()) {
        // A little apart per seller, so the page has prices to compare.
        const price = pricePaise + Math.round(pricePaise * 0.05 * k + (n % 3) * pricePaise * 0.02);
        await tx.execute(
          sql`insert into catalogue.offers (sku_id, seller_id, price_paise, in_stock, stock_qty, dispatch_days)
              values (${sku!.id}, ${sellerIds[sellerIndex]!}, ${price}, false, 0, ${(n + k) % 4})`,
        );
      }
    }
  });
  return plan;
}

export function parseArea(argv: readonly string[]): DemoArea {
  const value = (name: string) => argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const pincodes = value('pincodes');
  const district = value('district');
  return {
    ...(pincodes ? { pincodes: pincodes.split(',').map((each) => each.trim()).filter(Boolean) } : {}),
    ...(district ? { district } : {}),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const commit = process.argv.includes('--yes');
  const { database, databasePool } = await import('../platform/database/database.js');
  seedDemo(database, parseArea(process.argv), { commit })
    .then((plan) => {
      process.stdout.write(
        `${plan.products} dummy products (all out of stock), ${plan.sellers} dummy sellers, ${plan.offers} offers, ` +
          `${plan.brands} brands, serving ${plan.pincodes.length} pincodes (${plan.pincodes.slice(0, 6).join(', ')}${plan.pincodes.length > 6 ? ', …' : ''}).\n`,
      );
      process.stdout.write(commit ? 'Added. Take it off with remove-demo.\n' : 'Nothing added: run again with --yes.\n');
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
