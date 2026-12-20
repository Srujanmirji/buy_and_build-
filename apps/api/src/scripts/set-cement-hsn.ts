/**
 * Cement is HSN 2523. This fills it in on the cement in the catalogue that has
 * no HSN code yet, so orders and invoices carry one.
 *
 * The Cement category also holds bitumen, caustic soda, furnace oil and
 * plastics, each with a different code that is not confirmed. They are the
 * same named products `set-cement-gst` leaves alone, and are left here too.
 * Only products with no code are touched, so a code someone already set is
 * never overwritten and a second run is a no-op.
 *
 *   node dist/src/scripts/set-cement-hsn.js         # list what would change
 *   node dist/src/scripts/set-cement-hsn.js --yes   # then change it
 *
 * Every product it lists, changed or left, is printed with its SKU: keep the
 * output, it is the record of what moved.
 */
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { NOT_CEMENT, type CementProduct } from './set-cement-gst.js';

type Db = Pick<NodePgDatabase, 'execute' | 'transaction'>;

const CEMENT_HSN = '2523';

export interface SetCementHsnResult {
  changed: CementProduct[];
  left: CementProduct[];
}

// Compared lower-cased and trimmed, so "Caustic soda " is still recognised as not cement.
const names = sql.join(
  NOT_CEMENT.map((name) => sql`${name.toLowerCase()}`),
  sql`, `,
);

/** Cement with no code (leave = false) or the named non-cement with no code (leave = true). */
const uncoded = (leave: boolean) => sql`category = 'cement' and hsn_code is null
  and lower(btrim(name)) ${leave ? sql`in` : sql`not in`} (${names})`;

export async function setCementHsn(db: Db, { commit }: { commit: boolean }): Promise<SetCementHsnResult> {
  // One transaction: the rows listed are locked, and the update re-checks the
  // same conditions, so a concurrent edit cannot be overwritten.
  return db.transaction(async (tx) => {
    const list = async (query: ReturnType<typeof sql>) => (await tx.execute(query)).rows as unknown as CementProduct[];
    const changed = await list(
      sql`select sku_code as "skuCode", name from catalogue.skus where ${uncoded(false)} order by name for update`,
    );
    const left = await list(sql`select sku_code as "skuCode", name from catalogue.skus where ${uncoded(true)} order by name`);

    if (commit && changed.length > 0) {
      const updated = await list(
        sql`update catalogue.skus set hsn_code = ${CEMENT_HSN}, updated_at = now()
            where ${uncoded(false)} returning sku_code as "skuCode", name`,
      );
      if (updated.length !== changed.length) {
        throw new Error(`Expected to change ${changed.length} products but changed ${updated.length}: nothing was saved.`);
      }
    }
    return { changed, left };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const commit = process.argv.includes('--yes');
  const { database, databasePool } = await import('../platform/database/database.js');
  setCementHsn(database, { commit })
    .then(({ changed, left }) => {
      const lines = (list: CementProduct[]) => list.map(({ skuCode, name }) => `  ${skuCode}  ${name}`).join('\n');
      process.stdout.write(`${commit ? 'Set to HSN 2523' : 'Would set to HSN 2523'}: ${changed.length} cement products\n${lines(changed)}\n`);
      process.stdout.write(`Left with no code (not cement, code unconfirmed): ${left.length}\n${lines(left)}\n`);
      process.stdout.write(commit ? 'Done.\n' : 'Nothing changed: run again with --yes.\n');
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
