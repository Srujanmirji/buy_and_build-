import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { TradesRepository } from './trades.repository.js';
import { TradesService } from './trades.service.js';

/**
 * Paging through the trade directory, against real migrations and Postgres.
 * Ordering and offsets are SQL; only SQL can show a page repeating a row.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

async function setup(count: number) {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });

  // One owner each: the directory allows one business per person per trade.
  for (let index = 0; index < count; index += 1) {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+91980000${String(index).padStart(4, '0')}`],
    );
    // Every one rated the same, so only the tie-break decides the order.
    await pg.query(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, locality, city,
          rating_sum, rating_count, published_at)
       values ($1, $2, 'published', $3, 'plumbers', 'Vidyanagar', 'Hubballi', 8, 2, now())`,
      [`SRV-2026-${String(index).padStart(6, '0')}`, rows[0]!.id, `Plumber ${index}`],
    );
  }

  return new TradesService(new TradesRepository(drizzle(pg) as never));
}

test('pages of the directory never repeat or skip a business', async () => {
  const trades = await setup(5);
  const seen: string[] = [];

  for (let offset = 0; offset < 5; offset += 2) {
    const page = await trades.search({ category: 'plumbers', limit: 2, offset });
    assert.equal(page.total, 5, 'the total is the whole directory, on every page');
    seen.push(...page.items.map((item) => item.listingCode));
  }

  assert.equal(seen.length, 5);
  assert.equal(new Set(seen).size, 5, 'no business appears on two pages');
});

test('an offset past the end is an empty page, not an error', async () => {
  const trades = await setup(2);
  const page = await trades.search({ category: 'plumbers', offset: 50 });

  assert.deepEqual(page.items, []);
  assert.equal(page.total, 2);
});
