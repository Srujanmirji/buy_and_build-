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
 * A product's specifications, description and HSN code, through the real
 * migrations and Postgres: what the admin saves is what comes back, an edit
 * that leaves them out keeps them, and the database refuses a bad HSN code
 * even if something skips the service.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('ultratech', 'UltraTech') on conflict do nothing`);
  return { pg, service: new CatalogueService(new CatalogueRepository(db as never)) };
}

const PRODUCT = {
  skuCode: 'cem-spec-1',
  name: 'UltraTech Super Cement OPC 53',
  category: 'cement',
  brand: 'ultratech',
  unit: 'bag',
  gstRateBp: 2800,
};

test('a new product has no details until the admin writes them', async () => {
  const { service } = await setup();

  const saved = await service.saveProduct(PRODUCT);

  assert.deepEqual(saved.specs, []);
  assert.equal(saved.description, '');
  assert.deepEqual(saved.features, []);
  assert.equal(saved.hsnCode, null);
});

test('the details are saved, read back in order, and kept by an edit that leaves them out', async () => {
  const { service } = await setup();
  const specs = [
    { label: 'Grade', value: 'OPC 53' },
    { label: 'Weight', value: '50 kg' },
    { label: 'Standard', value: 'IS 269' },
  ];

  const features = ['Quick setting', 'Low heat of hydration'];
  const created = await service.saveProduct({
    ...PRODUCT,
    specs,
    description: 'For slabs.',
    features,
    images: ['https://cdn.example.com/front.jpg', 'https://cdn.example.com/back.jpg'],
    hsnCode: '2523',
  });
  const edited = await service.saveProduct({ ...PRODUCT, id: created.id, name: 'UltraTech Cement OPC 53' });

  assert.deepEqual(edited.specs, specs);
  assert.equal(edited.description, 'For slabs.');
  assert.deepEqual(edited.features, features);
  assert.deepEqual(edited.images, ['https://cdn.example.com/front.jpg', 'https://cdn.example.com/back.jpg']);
  assert.equal(edited.hsnCode, '2523');
  assert.equal(edited.name, 'UltraTech Cement OPC 53');
});

test('the database itself refuses an HSN code that is not 4 to 8 digits', async () => {
  const { pg, service } = await setup();
  const created = await service.saveProduct(PRODUCT);

  await assert.rejects(pg.query(`update catalogue.skus set hsn_code = 'abc' where id = $1`, [created.id]));
  await assert.rejects(pg.query(`update catalogue.skus set specs = '{}'::jsonb where id = $1`, [created.id]));
});
