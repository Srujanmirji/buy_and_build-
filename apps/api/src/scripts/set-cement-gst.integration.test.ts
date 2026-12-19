import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { setCementGst } from './set-cement-gst.js';

/**
 * Cement went from 28% to 18% GST on 22 September 2025. The Cement category on
 * production also holds bitumen, caustic soda and plastics whose rate nobody has
 * confirmed, so the script moves the cement and nothing else.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`);
  const add = (code: string, name: string, category: string, gstRateBp: number) =>
    pg.query(
      `insert into catalogue.skus (sku_code, name, brand, category, unit, gst_rate_bp) values ($1, $2, 'acme', $3, 'bag', $4)`,
      [code, name, category, gstRateBp],
    );
  await add('C-1', 'Ambuja PPC Cement 50kg', 'cement', 2800);
  await add('C-2', 'JK White Cement 50kg', 'cement', 2800);
  await add('C-3', 'Already Right Cement', 'cement', 1800);
  await add('B-1', 'Bitumen VG-30', 'cement', 2800);
  await add('B-2', 'Caustic Soda', 'cement', 2800);
  await add('S-1', 'TMT Bar 12mm', 'steel', 1800);
  await add('S-2', 'Sand', 'aggregates', 2800);
  const rates = async () =>
    Object.fromEntries(
      (await pg.query<{ sku_code: string; gst_rate_bp: number }>(`select sku_code, gst_rate_bp from catalogue.skus`)).rows.map(
        (row) => [row.sku_code, row.gst_rate_bp],
      ),
    );
  return { db, rates, add };
}

test('a dry run lists the cement it would change and changes nothing', async () => {
  const { db, rates } = await setup();
  const before = await rates();

  const plan = await setCementGst(db as never, { commit: false });

  assert.deepEqual(plan.changed.map((product) => product.skuCode).sort(), ['C-1', 'C-2']);
  assert.deepEqual(plan.left.map((product) => product.skuCode).sort(), ['B-1', 'B-2']);
  assert.deepEqual(await rates(), before);
});

test('with --yes real cement goes to 18% and the bitumen, soda, steel and sand stay as they were', async () => {
  const { db, rates } = await setup();

  const done = await setCementGst(db as never, { commit: true });

  assert.equal(done.changed.length, 2);
  assert.deepEqual(await rates(), { 'C-1': 1800, 'C-2': 1800, 'C-3': 1800, 'B-1': 2800, 'B-2': 2800, 'S-1': 1800, 'S-2': 2800 });
});

test('a named non-cement product with different case or stray spaces is still left alone', async () => {
  const { db, rates, add } = await setup();
  await add('B-3', ' bitumen vg-40 ', 'cement', 2800);
  await add('B-4', 'FURNACE OIL', 'cement', 2800);

  const done = await setCementGst(db as never, { commit: true });

  assert.deepEqual(done.changed.map((product) => product.skuCode).sort(), ['C-1', 'C-2']);
  const after = await rates();
  assert.equal(after['B-3'], 2800);
  assert.equal(after['B-4'], 2800);
});

test('running it again changes nothing', async () => {
  const { db, rates } = await setup();
  await setCementGst(db as never, { commit: true });
  const after = await rates();

  const again = await setCementGst(db as never, { commit: true });

  assert.equal(again.changed.length, 0);
  assert.deepEqual(await rates(), after);
});
