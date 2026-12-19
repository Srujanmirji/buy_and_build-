/**
 * Takes the dummy catalogue that seed-demo.ts loaded off the site: its
 * products, their offers, the eight dummy sellers and their accounts, any
 * enquiries buyers sent them, and the dummy brands. Touches nothing else: every
 * row it removes carries one of the demo marks (demo-catalogue.ts).
 *
 * All in one transaction. If anything real hangs off a dummy row (an order
 * with a dummy product in it, say), the database refuses and nothing at all is
 * removed.
 *
 *   node dist/src/scripts/remove-demo.js         # say what would go
 *   node dist/src/scripts/remove-demo.js --yes   # then remove it
 */
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DEMO_APPLICATION_PREFIX, DEMO_BRAND_PREFIX, DEMO_PHONE_PREFIX } from './demo-catalogue.js';
import { DEMO_SKU_PREFIX } from '../modules/catalogue/demo-products.js';

type Db = Pick<NodePgDatabase, 'execute' | 'transaction'>;

export interface RemoveDemoCount {
  products: number;
  offers: number;
  sellers: number;
  enquiries: number;
}

const DEMO_SKUS = sql`select id from catalogue.skus where sku_code like ${`${DEMO_SKU_PREFIX}%`}`;
const DEMO_USERS = sql`select id from identity.users where phone like ${`${DEMO_PHONE_PREFIX}%`}`;
const DEMO_SELLERS = sql`select id from identity.sellers where user_id in (${DEMO_USERS})`;

export async function removeDemo(db: Db, { commit }: { commit: boolean }): Promise<RemoveDemoCount> {
  const [count] = (
    await db.execute(sql`select
      (select count(*)::int from catalogue.skus where id in (${DEMO_SKUS})) as products,
      (select count(*)::int from catalogue.offers where sku_id in (${DEMO_SKUS}) or seller_id in (${DEMO_SELLERS})) as offers,
      (select count(*)::int from identity.sellers where id in (${DEMO_SELLERS})) as sellers,
      (select count(*)::int from orders.material_enquiries where seller_id in (${DEMO_SELLERS})) as enquiries`)
  ).rows as unknown as RemoveDemoCount[];
  if (!commit) return count!;

  await db.transaction(async (tx) => {
    await tx.execute(sql`delete from orders.material_enquiries where seller_id in (${DEMO_SELLERS})`);
    await tx.execute(sql`delete from catalogue.offers where sku_id in (${DEMO_SKUS}) or seller_id in (${DEMO_SELLERS})`);
    await tx.execute(sql`delete from catalogue.skus where id in (${DEMO_SKUS})`);
    await tx.execute(
      sql`delete from catalogue.brands b where b.slug like ${`${DEMO_BRAND_PREFIX}%`}
          and not exists (select 1 from catalogue.skus s where s.brand = b.slug)`,
    );
    // Their pincodes go with them.
    const applications = (
      await tx.execute(sql`delete from identity.sellers where id in (${DEMO_SELLERS}) returning application_id`)
    ).rows as { application_id: string }[];
    for (const { application_id: id } of applications) {
      await tx.execute(
        sql`delete from identity.seller_applications where id = ${id} and reference_number like ${`${DEMO_APPLICATION_PREFIX}%`}`,
      );
    }
    await tx.execute(sql`delete from identity.users where id in (${DEMO_USERS})`);
  });
  return count!;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const commit = process.argv.includes('--yes');
  const { database, databasePool } = await import('../platform/database/database.js');
  removeDemo(database, { commit })
    .then((count) => {
      process.stdout.write(
        `${count.products} dummy products, ${count.offers} offers, ${count.sellers} dummy sellers, ${count.enquiries} enquiries to them.\n`,
      );
      process.stdout.write(commit ? 'Removed.\n' : 'Nothing removed: run again with --yes.\n');
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
