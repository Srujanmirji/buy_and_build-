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

test('suggestions: found from names, recorded once, approved into a product with options or dismissed for good', async () => {
  const { pg, service, mm8, mm10, mm12 } = await setup();
  const admin = (await pg.query<{ id: string }>(`insert into identity.users (phone, role) values ('+919800000009', 'admin') returning id`))
    .rows[0]!.id;
  // Names that say their sizes.
  for (const [product, size] of [[mm8, '8mm'], [mm10, '10mm'], [mm12, '12mm']] as const) {
    await pg.query('update catalogue.skus set name = $1 where id = $2', [`JSW Neosteel ${size}`, product.id]);
  }

  // A look first changes nothing.
  const looked = await service.findGroupSuggestions({ commit: false });
  assert.equal(looked.suggestions.length, 1);
  assert.equal(looked.added, 0);
  assert.equal((await service.productGroupSuggestions()).items.length, 0);

  assert.equal((await service.findGroupSuggestions({ commit: true })).added, 1);
  // Run again: the products are waiting in a suggestion, so nothing new.
  assert.deepEqual(await service.findGroupSuggestions({ commit: true }), { suggestions: [], added: 0 });

  const [suggestion] = (await service.productGroupSuggestions()).items;
  assert.equal(suggestion?.name, 'JSW Neosteel');
  assert.deepEqual(
    suggestion?.options.map((option) => [option.skuCode, option.values.Diameter, option.isGrouped]),
    [
      ['tmt-8', '8 mm', false],
      ['tmt-10', '10 mm', false],
      ['tmt-12', '12 mm', false],
    ],
  );
  // No product belongs to anything until someone approves it.
  assert.equal((await pg.query('select 1 from catalogue.skus where group_id is not null')).rows.length, 0);

  // Approved with a change: the team drops 12 mm and renames it.
  const saved = await service.saveProductGroup(
    {
      suggestionId: suggestion!.id,
      name: 'JSW Neosteel TMT',
      category: 'steel',
      brand: 'jsw',
      optionNames: ['Diameter'],
      options: suggestion!.options.slice(0, 2).map(({ skuId, values }) => ({ skuId, values })),
    },
    admin,
  );
  assert.equal(saved.options.length, 2);
  assert.equal((await service.productGroupSuggestions()).items.length, 0);
  const decided = await pg.query<{ status: string; group_id: string; decided_by: string }>(
    'select status, group_id, decided_by from catalogue.product_group_suggestions',
  );
  assert.deepEqual(decided.rows, [{ status: 'approved', group_id: saved.id, decided_by: admin }]);
  await assert.rejects(
    service.saveProductGroup({ ...GROUP, suggestionId: suggestion!.id, options: [] }, admin),
    { code: 'SUGGESTION_DECIDED' },
  );

  // 12 mm alone is not suggested again; dismissing works and sticks.
  await pg.query('update catalogue.skus set group_id = null, option_values = $1 where id = $2', ['{}', mm12.id]);
  await pg.query(
    `insert into catalogue.product_group_suggestions (name, category, brand, option_names, options, fingerprint)
     values ('Odd', 'steel', 'jsw', '{Diameter}', $1, 'odd')`,
    [JSON.stringify([{ skuId: mm12.id, values: { Diameter: '12 mm' } }])],
  );
  const odd = (await service.productGroupSuggestions()).items.find((item) => item.name === 'Odd')!;
  await service.dismissProductGroupSuggestion(odd.id, admin);
  await assert.rejects(service.dismissProductGroupSuggestion(odd.id, admin), { code: 'SUGGESTION_DECIDED' });
  await assert.rejects(service.dismissProductGroupSuggestion('00000000-0000-4000-8000-000000000000', admin), {
    code: 'SUGGESTION_NOT_FOUND',
  });
});
