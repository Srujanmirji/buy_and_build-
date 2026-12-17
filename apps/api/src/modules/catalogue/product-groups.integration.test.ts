import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { CatalogueRepository } from './catalogue.repository.js';
import { CatalogueService } from './catalogue.service.js';

/**
 * Products with options, through the real migrations: existing products
 * become options of one product, keep their own codes, can be moved and
 * released, and cannot be taken from another product with options.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('jsw', 'JSW') on conflict do nothing`);
  const service = new CatalogueService(new CatalogueRepository(db as never));
  const product = (code: string) =>
    service.saveProduct({ skuCode: code, name: `JSW TMT ${code}`, category: 'steel', brand: 'jsw', unit: 'kg', gstRateBp: 1800 });
  const [mm8, mm10, mm12] = [await product('tmt-8'), await product('tmt-10'), await product('tmt-12')];
  return { pg, service, mm8, mm10, mm12 };
}

const GROUP = { name: 'JSW Neosteel TMT Fe 550D', category: 'steel', brand: 'jsw', optionNames: ['Diameter', 'Grade'] };

test('existing products become the options of one product, each keeping its code', async () => {
  const { service, mm8, mm10 } = await setup();

  const saved = await service.saveProductGroup({
    ...GROUP,
    options: [
      { skuId: mm8.id, values: { Diameter: '8 mm', Grade: 'Fe 550D' } },
      { skuId: mm10.id, values: { Diameter: ' 10  mm ', Grade: 'Fe 550D' } },
    ],
  });

  assert.deepEqual(saved.optionNames, ['Diameter', 'Grade']);
  assert.deepEqual(
    saved.options.map((option) => [option.skuCode, option.values.Diameter]),
    [
      ['tmt-10', '10 mm'],
      ['tmt-8', '8 mm'],
    ],
  );
  assert.equal((await service.productGroups({ q: 'neosteel' })).items.length, 1);
});

test('saving the list again replaces it: a product left out stands on its own again', async () => {
  const { pg, service, mm8, mm10, mm12 } = await setup();
  const first = await service.saveProductGroup({
    ...GROUP,
    options: [
      { skuId: mm8.id, values: { Diameter: '8 mm', Grade: 'Fe 550D' } },
      { skuId: mm10.id, values: { Diameter: '10 mm', Grade: 'Fe 550D' } },
    ],
  });

  // 8 mm and 10 mm swap values in one save, and 12 mm joins.
  const second = await service.saveProductGroup({
    ...GROUP,
    id: first.id,
    options: [
      { skuId: mm8.id, values: { Diameter: '10 mm', Grade: 'Fe 550D' } },
      { skuId: mm12.id, values: { Diameter: '12 mm', Grade: 'Fe 550D' } },
    ],
  });

  assert.deepEqual(second.options.map((option) => option.skuCode).sort(), ['tmt-12', 'tmt-8']);
  const released = await pg.query<{ group_id: string | null; option_values: object }>(
    `select group_id, option_values from catalogue.skus where id = $1`,
    [mm10.id],
  );
  assert.equal(released.rows[0]?.group_id, null);
  assert.deepEqual(released.rows[0]?.option_values, {});
});

test('a product already an option elsewhere, a missing value, or a repeated combination is refused', async () => {
  const { service, mm8, mm10 } = await setup();
  await service.saveProductGroup({ ...GROUP, options: [{ skuId: mm8.id, values: { Diameter: '8 mm', Grade: 'Fe 550D' } }] });

  await assert.rejects(
    () => service.saveProductGroup({ ...GROUP, name: 'Another', options: [{ skuId: mm8.id, values: { Diameter: '8 mm', Grade: 'Fe 500' } }] }),
    { code: 'SKU_IN_OTHER_GROUP', message: /tmt-8/ },
  );
  await assert.rejects(
    () => service.saveProductGroup({ ...GROUP, name: 'Another', options: [{ skuId: mm10.id, values: { Diameter: '10 mm' } }] }),
    { code: 'MISSING_OPTION_VALUE', message: /Grade/ },
  );
  await assert.rejects(
    () =>
      service.saveProductGroup({
        ...GROUP,
        name: 'Another',
        optionNames: ['Diameter'],
        options: [
          { skuId: mm10.id, values: { Diameter: '10 mm' } },
          { skuId: mm8.id, values: { Diameter: '10 MM' } },
        ],
      }),
    { code: 'DUPLICATE_OPTION' },
  );
});

test('a seller offer can carry dispatch days, from the same day up to 60', async () => {
  const { pg, mm8 } = await setup();

  await pg.query(`insert into catalogue.offers (sku_id, price_paise, dispatch_days) values ($1, 7000, 0)`, [mm8.id]);
  await assert.rejects(pg.query(`update catalogue.offers set dispatch_days = 61 where sku_id = $1`, [mm8.id]));
});
