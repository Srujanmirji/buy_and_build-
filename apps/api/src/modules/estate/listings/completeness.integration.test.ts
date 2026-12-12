import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** The owner's own list says how much of each listing is filled in, for its strength bar. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000500') returning id`);
  const owner = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (details: Record<string, unknown> = {}) =>
    estate.submit(
      {
        title: 'A flat',
        purpose: 'rent',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        monthlyRentPaise: 15_000_00,
        ...details,
      } as never,
      owner,
    );
  return { pg, owner, estate, post };
}

test('a bare listing reports nothing filled in beyond the basics', async () => {
  const { estate, owner, post } = await setup();
  await post();

  const [mine] = await estate.listMine(owner);

  assert.deepEqual(mine!.completeness, {
    photoCount: 0,
    descriptionLength: 0,
    hasArea: false,
    hasBedrooms: false,
    hasDeposit: false,
    hasAvailableFrom: false,
    hasPossession: false,
  });
});

test('a filled-in listing reports what it has, and counts only photos', async () => {
  const { pg, estate, owner, post } = await setup();
  const listing = await post({
    description: 'Second floor flat with morning light.',
    builtUpAreaSqft: 900,
    bedrooms: 2,
    securityDepositPaise: 45_000_00,
    availableFrom: '2026-12-01',
  });
  for (const [kind, n] of [['photo', 2], ['floor_plan', 1]] as const) {
    for (let i = 0; i < n; i += 1) {
      await pg.query(
        `insert into estate.listing_media (listing_id, kind, url, is_cover, sort_order) values ($1, $2, $3, false, $4)`,
        [listing.id, kind, `/${kind}-${i}`, i],
      );
    }
  }
  // One an admin removed does not count either.
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, sort_order, removed_at, removed_reason)
     values ($1, 'photo', '/removed', 9, now(), 'Blurred')`,
    [listing.id],
  );

  const [mine] = await estate.listMine(owner);

  assert.deepEqual(mine!.completeness, {
    photoCount: 2,
    descriptionLength: 37,
    hasArea: true,
    hasBedrooms: true,
    hasDeposit: true,
    hasAvailableFrom: true,
    hasPossession: false,
  });
});
