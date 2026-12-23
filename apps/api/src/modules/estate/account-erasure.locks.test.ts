import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { eraseEstateAccount } from './account-erasure.js';
import { EstateRepository } from './listings/listings.repository.js';
import { ProjectsRepository } from './projects/projects.repository.js';

/**
 * An upload that lands while its owner's account is being deleted must not
 * leave a photo behind. Only a real server has a second connection to race
 * with, so this needs TEST_DATABASE_URL.
 */
const PHONE = '+919800000902';

async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string, params: unknown[] = []) =>
    (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
  const owner = await one(`insert into identity.users (phone) values ($1) returning id`, [PHONE]);
  const listingId = await one(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title, property_type, locality_public, city, state, relationship, monthly_rent_paise)
     values ('PROP-LOCK', $1, 'rent', 'published', 'Flat', 'apartment', 'Vidyanagar', 'Hubballi', 'Karnataka', 'owner', 1500000) returning id`,
    [owner],
  );
  const builderId = await one(
    `insert into estate.builders (slug, name, managed_by_user_id) values ('b', 'B', $1) returning id`,
    [owner],
  );
  const projectId = await one(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status, name, locality_public, city, state)
     values ('PRJ-LOCK', $1, $2, 'draft', 'under_construction', 'Towers', 'Vidyanagar', 'Hubballi', 'Karnataka') returning id`,
    [builderId, owner],
  );
  return { db, pool, owner, listingId, projectId };
}

for (const kind of ['listing', 'project'] as const) {
  test(
    `a ${kind} photo uploaded while the account is being deleted keeps nothing`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool, owner, listingId, projectId } = await setup(t);
      const file = {
        kind: 'photo' as const,
        storageKey: 'listings/late.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 1,
      };
      const upload = () =>
        kind === 'listing'
          ? new EstateRepository(db as never).addPhoto(
              { ...file, id: randomUUID(), listingId, tag: null, url: '/v1/x' },
              20,
              owner,
            )
          : new ProjectsRepository(db as never).addMedia({ ...file, projectId }, 20, (id) => id);

      let late!: ReturnType<typeof upload>;
      await db.transaction(async (tx) => {
        // As identity's eraseAccount does before any module's part.
        await tx.execute(`select 1 from identity.users where id = '${owner}' for update`);
        await eraseEstateAccount(tx as never, owner, PHONE);
        late = upload();
        let settled = false;
        void (late as Promise<unknown>).finally(() => (settled = true));
        for (let tries = 0; tries < 50 && !settled; tries += 1) {
          const waiting = await pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (waiting.rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        // Identity's part, in the same transaction.
        await tx.execute(`update identity.users set disabled_at = now() where id = '${owner}'`);
      });

      const result = await late;
      assert.ok(result === null || ('added' in result && !result.added));
      const left = await pool.query(
        'select 1 from estate.listing_media union all select 1 from estate.project_media',
      );
      assert.equal(left.rowCount, 0);
    },
  );
}
