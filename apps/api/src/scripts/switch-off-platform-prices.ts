/**
 * Switches off the prices that belong to no seller.
 *
 * The first catalogue shipped with example prices, and migration 0015 kept
 * them as the platform's own stock. Nobody sells at them. Every price a shop
 * sets carries that shop's id, so "no seller" is exactly this set. The
 * products stay: without a price they are open to enquiry, like the others.
 *
 *   node dist/src/scripts/switch-off-platform-prices.js         # list them
 *   node dist/src/scripts/switch-off-platform-prices.js --yes   # then switch them off
 *
 * Keep the output: it is the record of what was switched off. Nothing is
 * deleted, so setting `is_active` back undoes it.
 */
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

type Db = Pick<NodePgDatabase, 'execute' | 'transaction'>;

export interface PlatformPrice {
  skuCode: string;
  name: string;
  pricePaise: number;
}

export async function switchOffPlatformPrices(
  db: Db,
  { commit }: { commit: boolean },
): Promise<PlatformPrice[]> {
  // One transaction with the rows locked, so what is listed is what changes.
  return db.transaction(async (tx) => {
    const prices = (
      await tx.execute(sql`select s.sku_code as "skuCode", s.name, o.price_paise::int as "pricePaise"
        from catalogue.offers o join catalogue.skus s on s.id = o.sku_id
        where o.seller_id is null and o.is_active order by s.sku_code for update of o`)
    ).rows as unknown as PlatformPrice[];
    if (commit) {
      await tx.execute(
        sql`update catalogue.offers set is_active = false, updated_at = now() where seller_id is null and is_active`,
      );
    }
    return prices;
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const commit = process.argv.includes('--yes');
  const { database, databasePool } = await import('../platform/database/database.js');
  switchOffPlatformPrices(database, { commit })
    .then((prices) => {
      const lines = prices.map(
        ({ skuCode, name, pricePaise }) => `  ${skuCode}  ${pricePaise} paise  ${name}\n`,
      );
      process.stdout.write(
        `${commit ? 'Switched off' : 'Would switch off'}: ${prices.length} prices with no seller\n${lines.join('')}`,
      );
      process.stdout.write(commit ? 'Done.\n' : 'Nothing changed: run again with --yes.\n');
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
