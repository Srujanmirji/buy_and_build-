import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { setCementHsn } from './set-cement-hsn.js';

/**
 * Cement is HSN 2523. The Cement category on production also holds bitumen,
 * caustic soda and plastics with other codes, so the script fills the cement
 * that has no code and nothing else, and never overwrites a code someone set.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`);
  const add = (code: string, name: string, category: string, hsnCode: string | null) =>
    pg.query(
      `insert into catalogue.skus (sku_code, name, brand, category, unit, gst_rate_bp, hsn_code) values ($1, $2, 'acme', $3, 'bag', 1800, $4)`,
      [code, name, category, hsnCode],
    );
  await add('C-1', 'Ambuja PPC Cement 50kg', 'cement', null);
  await add('C-2', 'JK White Cement 50kg', 'cement', null);
  await add('C-3', 'Already Coded Cement', 'cement', '2523');
  await add('C-4', 'Other Code Cement', 'cement', '2524');
  await add('B-1', 'Bitumen VG-30', 'cement', null);
  await add('B-2', ' caustic SODA ', 'cement', null);
  await add('S-1', 'TMT Bar 12mm', 'steel', null);
  const codes = async () =>
    Object.fromEntries(
      (await pg.query<{ sku_code: string; hsn_code: string | null }>(`select sku_code, hsn_code from catalogue.skus`)).rows.map(
        (row) => [row.sku_code, row.hsn_code],
      ),
    );
  return { db, codes };
}

test('a dry run lists the cement it would code and changes nothing', async () => {
  const { db, codes } = await setup();
  const before = await codes();

  const plan = await setCementHsn(db as never, { commit: false });

  assert.deepEqual(plan.changed.map((product) => product.skuCode).sort(), ['C-1', 'C-2']);
  assert.deepEqual(plan.left.map((product) => product.skuCode).sort(), ['B-1', 'B-2']);
  assert.deepEqual(await codes(), before);
});

test('with --yes empty cement gets 2523 and codes already set, bitumen, soda and steel stay as they were', async () => {
  const { db, codes } = await setup();

  const done = await setCementHsn(db as never, { commit: true });

  assert.equal(done.changed.length, 2);
  assert.deepEqual(await codes(), {
    'C-1': '2523',
    'C-2': '2523',
    'C-3': '2523',
    'C-4': '2524',
    'B-1': null,
    'B-2': null,
    'S-1': null,
  });
});

test('running it again changes nothing', async () => {
  const { db, codes } = await setup();
  await setCementHsn(db as never, { commit: true });
  const after = await codes();

  const again = await setCementHsn(db as never, { commit: true });

  assert.equal(again.changed.length, 0);
  assert.deepEqual(await codes(), after);
});
