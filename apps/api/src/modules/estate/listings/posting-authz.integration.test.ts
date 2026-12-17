import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { ListingDocumentsRepository } from '../documents/listing-documents.repository.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Who may post what, and what an edit, a document or a take-down does to a
 * listing already live (security audit 2026-12-17: M1, M2, M3, M8).
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const FLAT = {
  title: 'Three bedroom flat',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  relationship: 'owner',
  salePricePaise: 60_00_000_00,
} as const;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  let phone = 9800000900;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [`+91${(phone += 1)}`]))
      .rows[0]!.id;
  const applied = async (status: string) => {
    const id = await user();
    await pg.query(
      `insert into identity.agent_applications (user_id, reference_number, agent_type, status)
       values ($1, $2, 'independent_agent', $3)`,
      [id, `AG-${id.slice(0, 8)}`, status],
    );
    return id;
  };
  const admin = await user();
  const repository = new EstateRepository(db as never);
  const estate = new EstateService(
    repository,
    undefined,
    new NotificationsService(new NotificationsRepository()),
    {
      async awardForApprovedListing() {
        return { paid: false as const, reason: 'no_referral_code' as const };
      },
    },
    { remove: async () => undefined },
  );
  const status = async (id: string) =>
    (await pg.query<{ status: string; is_verified: boolean }>(`select status, is_verified from estate.listings where id = $1`, [id]))
      .rows[0]!;
  return { pg, db, user, applied, admin, repository, estate, status };
}

test('M3: the verified badge goes when where or what the property is changes, or its document does', async () => {
  const { pg, db, user, estate, status } = await setup();
  const owner = await user();
  const listing = await estate.submit(FLAT as never, owner);
  const verify = () => pg.query(`update estate.listings set is_verified = true where id = $1`, [listing.id]);

  await verify();
  await estate.update(listing.id, owner, { title: 'Sunny three bedroom flat', salePricePaise: 58_00_000_00 } as never);
  assert.equal((await status(listing.id)).is_verified, true);

  await estate.update(listing.id, owner, { city: 'Pune', localityPublic: 'Baner' } as never);
  assert.equal((await status(listing.id)).is_verified, false);

  await verify();
  await estate.update(listing.id, owner, { carpetAreaSqft: 1400 } as never);
  assert.equal((await status(listing.id)).is_verified, false);

  const documents = new ListingDocumentsRepository(db as never);
  for (const key of ['listings/deed-1.pdf', 'listings/deed-2.pdf']) {
    await verify();
    await documents.put({ listingId: listing.id, kind: 'ownership_proof', storageKey: key, fileName: 'deed.pdf' });
    assert.equal((await status(listing.id)).is_verified, false);
  }
});
