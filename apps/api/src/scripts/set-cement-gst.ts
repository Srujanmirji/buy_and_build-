/**
 * Cement went from 28% to 18% GST on 22 September 2025 (GST Council, 56th
 * meeting). This sets that on the cement in the catalogue.
 *
 * The Cement category also holds bitumen, caustic soda, furnace oil and
 * plastics. Their rate is not confirmed, so they are named here and left at
 * whatever they are. Only products still at 28% are touched, which makes a
 * second run a no-op.
 *
 *   node dist/src/scripts/set-cement-gst.js         # list what would change
 *   node dist/src/scripts/set-cement-gst.js --yes   # then change it
 *
 * Every product it lists, changed or left, is printed with its SKU: keep the
 * output, it is the record of what moved.
 */
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

type Db = Pick<NodePgDatabase, 'execute' | 'transaction'>;

const GST_28_BP = 2800;
const GST_18_BP = 1800;

export const NOT_CEMENT = [
  'Bitumen VG-30',
  'Bitumen VG-40',
  'Standard Packed Bitumen IS 8887:2018 RS-1',
  'Caustic Soda',
  'Dense Soda Ash',
  'Furnace Oil',
  'Light Diesel Oil',
  'HDPE Blow',
  'LLDPE Film',
  'PP Raffia',
  'PVC Resin K-67',
];

export interface CementProduct {
  skuCode: string;
  name: string;
}

export interface SetCementGstResult {
  changed: CementProduct[];
  left: CementProduct[];
}

// Compared lower-cased and trimmed, so "Caustic soda " is still recognised as not cement.
const names = sql.join(
  NOT_CEMENT.map((name) => sql`${name.toLowerCase()}`),
  sql`, `,
);

/** Cement still at 28% (leave = false) or the named non-cement still at 28% (leave = true). */
const at28 = (leave: boolean) => sql`category = 'cement' and gst_rate_bp = ${GST_28_BP}
  and lower(btrim(name)) ${leave ? sql`in` : sql`not in`} (${names})`;

export async function setCementGst(db: Db, { commit }: { commit: boolean }): Promise<SetCementGstResult> {
  // One transaction: the rows listed are locked, and the update re-checks the
  // same conditions, so a concurrent edit cannot be overwritten.
  return db.transaction(async (tx) => {
    const list = async (query: ReturnType<typeof sql>) => (await tx.execute(query)).rows as unknown as CementProduct[];
    const changed = await list(
      sql`select sku_code as "skuCode", name from catalogue.skus where ${at28(false)} order by name for update`,
    );
    const left = await list(sql`select sku_code as "skuCode", name from catalogue.skus where ${at28(true)} order by name`);

    if (commit && changed.length > 0) {
      const updated = await list(
        sql`update catalogue.skus set gst_rate_bp = ${GST_18_BP}, updated_at = now()
            where ${at28(false)} returning sku_code as "skuCode", name`,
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
  setCementGst(database, { commit })
    .then(({ changed, left }) => {
      const lines = (list: CementProduct[]) => list.map(({ skuCode, name }) => `  ${skuCode}  ${name}`).join('\n');
      process.stdout.write(`${commit ? 'Set to 18%' : 'Would set to 18%'}: ${changed.length} cement products\n${lines(changed)}\n`);
      process.stdout.write(`Left at 28% (not cement, rate unconfirmed): ${left.length}\n${lines(left)}\n`);
      process.stdout.write(commit ? 'Done.\n' : 'Nothing changed: run again with --yes.\n');
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
