import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { SavedSearchesRepository } from './saved-searches.repository.js';
import { MAX_SAVED_SEARCHES, SavedSearchesService } from './saved-searches.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** The saved-search cap against real Postgres, where parallel saves race. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

test(`saving many searches at once still stops at ${MAX_SAVED_SEARCHES}`, async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = (await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000901') returning id`))
    .rows[0]!.id;
  const service = new SavedSearchesService(new SavedSearchesRepository(db as never), async () => ({ total: 0 }));

  const results = await Promise.allSettled(
    Array.from({ length: MAX_SAVED_SEARCHES + 5 }, (_, index) =>
      service.add(user, { label: `Search ${index}`, url: `/properties/search?page=${index}`, query: {} }),
    ),
  );

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, MAX_SAVED_SEARCHES);
  const saved = await pg.query('select 1 from estate.saved_searches where user_id = $1', [user]);
  assert.equal(saved.rows.length, MAX_SAVED_SEARCHES);
});

test(`at ${MAX_SAVED_SEARCHES} searches, saving one of them again still renames it`, async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = (await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000902') returning id`))
    .rows[0]!.id;
  const service = new SavedSearchesService(new SavedSearchesRepository(db as never), async () => ({ total: 0 }));
  for (let index = 0; index < MAX_SAVED_SEARCHES; index += 1) {
    await service.add(user, { label: `Search ${index}`, url: `/properties/search?page=${index}`, query: {} });
  }

  const renamed = await service.add(user, { label: 'Renamed', url: '/properties/search?page=0', query: {} });

  assert.equal(renamed.label, 'Renamed');
  await assert.rejects(service.add(user, { label: 'New', url: '/properties/search?page=99', query: {} }));
  const saved = await pg.query('select 1 from estate.saved_searches where user_id = $1', [user]);
  assert.equal(saved.rows.length, MAX_SAVED_SEARCHES);
});

test('a place name with an apostrophe or brackets can be saved, as installed apps write it', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = (await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000903') returning id`))
    .rows[0]!.id;
  const service = new SavedSearchesService(new SavedSearchesRepository(db as never), async () => ({ total: 0 }));
  // encodeURIComponent leaves ' ( ) ! * ~ as they are.
  const url = `/properties/search?q=${encodeURIComponent("Teacher's Colony (East)!*~")}`;

  const saved = await service.add(user, { label: 'x', url, query: {} });

  assert.equal(saved.url, '/properties/search?q=Teacher%27s%20Colony%20%28East%29%21%2A%7E');
  assert.equal(decodeURIComponent(saved.url.split('q=')[1]!), "Teacher's Colony (East)!*~");
  assert.equal((await service.add(user, { label: 'again', url, query: {} })).id, saved.id);
  for (const bad of ['//evil.example/properties/', '/properties/a"b', '/properties/<b>', '/properties/a#b', '/properties/a b', '/properties/a\\b']) {
    await assert.rejects(service.add(user, { label: 'x', url: bad, query: {} }), /cannot be saved/, bad);
  }
});
