import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { ProjectsRepository } from './projects.repository.js';

/** Projects and their builders are found by a city's names, as listings are. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

test('a city finds the projects and builders in its districts', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(pg), { migrationsFolder });
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values ('560066', 'Bengaluru Urban', 'Karnataka')`,
  );
  const { rows: users } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000779') returning id`,
  );
  const { rows: builders } = await pg.query<{ id: string }>(
    `insert into estate.builders (slug, name, managed_by_user_id) values ('acme-homes', 'Acme Homes', $1) returning id`,
    [users[0]!.id],
  );
  await pg.query(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       name, locality_public, city, state, pincode, published_at)
     values ('PRJ-2026-000001', $1, $2, 'published', 'ready', 'Sky Gardens', 'Whitefield', 'Whitefield', 'Karnataka', '560066', now()),
            ('PRJ-2026-000002', $1, $2, 'published', 'ready', 'Lake View', 'Hebbal', 'Bangalore', 'Karnataka', null, now())`,
    [builders[0]!.id, users[0]!.id],
  );
  const repository = new ProjectsRepository(drizzle(pg) as never);
  const page = { limit: 10, offset: 0 };

  assert.equal((await repository.searchPublished({ ...page, city: 'Bengaluru' })).total, 2);
  assert.equal((await repository.searchPublished({ ...page, city: 'Bengaluru Urban' })).total, 2);
  assert.equal((await repository.searchPublished({ ...page, city: 'Pune' })).total, 0);
  assert.equal((await repository.listPublicBuilders({ ...page, city: 'Bengaluru' })).total, 1);
  assert.equal((await repository.listPublicBuilders({ ...page, city: 'Pune' })).total, 0);
});
