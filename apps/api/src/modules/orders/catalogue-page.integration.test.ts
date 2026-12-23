import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

/** About 30 ms when each product looks its group up by index, over 5 s when it walks every code. */
const TOO_SLOW_MS = 1_500;

test('a page of a big catalogue stays quick when one product has many sizes', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`
    insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing;
    insert into catalogue.skus (sku_code, name, category, brand, unit)
      select 'gen-' || n, 'Product ' || n, 'steel', 'acme', 'piece' from generate_series(1, 10000) n;
    with made as (
      insert into catalogue.product_groups (name, category, brand, option_names)
        values ('TMT Bar', 'steel', 'acme', '{Diameter}') returning id
    )
    insert into catalogue.skus (sku_code, name, category, brand, unit, group_id, option_values)
      select 'aaa-' || n, 'TMT Bar ' || n || ' mm', 'steel', 'acme', 'kg', made.id, jsonb_build_object('Diameter', n || ' mm')
      from made, generate_series(1, 40) n;
    analyze catalogue.skus;
  `);
  const orders = new OrdersService(new OrdersRepository(db as never));

  const started = performance.now();
  const { items } = await orders.catalogue({ category: 'steel', limit: '24', offset: '0' });
  const tookMs = performance.now() - started;

  assert.equal(items.length, 24);
  assert.ok(items.every((item) => item.group?.optionCount === 40), 'the sizes sit side by side, first');
  // Admins may put an underscore in a code; its page must still open.
  await pg.exec(`update catalogue.skus set sku_code = 'ultra_opc_53' where sku_code = 'gen-1'`);
  assert.equal((await orders.catalogue({ code: 'ultra_opc_53' })).items.length, 1);
  // No limit is a page too, still counted in full; products asked for by name all come back.
  const unasked = await orders.catalogue({});
  assert.equal(new Set(unasked.items.map((item) => item.id)).size, 100);
  assert.equal(unasked.total, 10_040);
  const codes = Array.from({ length: 50 }, (_, index) => `gen-${index + 2}`).join(',');
  assert.equal((await orders.catalogue({ code: codes })).items.length, 50);
  assert.ok(tookMs < TOO_SLOW_MS, `one page took ${Math.round(tookMs)} ms`);
});
