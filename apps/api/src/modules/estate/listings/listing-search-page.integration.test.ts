import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { EstateRepository } from './listings.repository.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

test('a search picks its page from ids first, then reads those rows in order', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(pg), { migrationsFolder });
  const { rows: users } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000780') returning id`,
  );
  await pg.query(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
       locality_public, city, state, property_type, relationship, monthly_rent_paise, published_at)
     select 'PROP-2026-00000' || n, $1, 'rent', 'published', 'Flat ' || n, 'Saptapur', 'Dharwad',
       'Karnataka', 'apartment', 'owner', n * 100000, now() - n * interval '1 day'
     from generate_series(1, 5) as n`,
    [users[0]!.id],
  );
  const queries: string[] = [];
  const repository = new EstateRepository(
    drizzle(pg, { logger: { logQuery: (query) => queries.push(query) } }) as never,
  );

  const newest = await repository.searchPublished({ limit: 2, offset: 2 });
  assert.deepEqual(
    newest.rows.map((row) => row.listingCode),
    ['PROP-2026-000003', 'PROP-2026-000004'],
  );
  assert.equal(newest.total, 5);
  assert.match(queries[0]!, /"listings"\."id" in \(select "id" from "estate"\."listings"/);

  const dearest = await repository.searchPublished({ limit: 2, offset: 0, sort: 'price_high_low' });
  assert.deepEqual(
    dearest.rows.map((row) => row.listingCode),
    ['PROP-2026-000005', 'PROP-2026-000004'],
  );
});
