import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { eraseEstateAccount } from './account-erasure.js';
import { EstateRepository } from './listings/listings.repository.js';
import { ProjectsRepository } from './projects/projects.repository.js';
import { ListingReportsRepository } from './reports/listing-reports.repository.js';

/**
 * A decision made while the owner is deleting their account waits for the
 * deletion, instead of holding the listing while its notice waits for the
 * account. Only a real server has a second connection to race with, so this
 * needs TEST_DATABASE_URL.
 */
const PHONE = '+919800000903';

type Ids = { listingId: string; projectId: string; staff: string };
type Tell = (tx: Executor) => Promise<void>;

// `after` is what each finds once the deletion has gone first.
const DECISIONS: Record<
  string,
  { after: unknown; act: (db: never, ids: Ids, tell: Tell) => Promise<unknown> }
> = {
  'an admin takes the listing down': {
    after: null,
    act: (db, { listingId, staff }, tell) =>
      new EstateRepository(db).takeDown(listingId, staff, 'Not theirs', tell),
  },
  'a moderator approves the listing': {
    after: null,
    act: (db, { listingId, staff }, tell) =>
      new EstateRepository(db).setModerationResult(listingId, 'published', staff, undefined, tell),
  },
  'a report hides the listing': {
    after: { outcome: 'not_found' },
    act: (db, { staff }, tell) =>
      new ListingReportsRepository(db).report(
        { listingCode: 'PROP-LOCK', note: null, reason: 'wrong_info', reporterUserId: staff },
        1,
        tell,
      ),
  },
  'reports end in a take-down': {
    after: { listingCode: 'PROP-LOCK', status: 'rejected', reportsClosed: 1 },
    act: (db, { listingId, staff }, tell) =>
      new ListingReportsRepository(db).resolve(
        { decision: 'take_down', listingId, resolvedBy: staff, reviewerFeedback: 'Not theirs' },
        tell,
      ),
  },
  'a project is approved': {
    after: null,
    act: (db, { projectId }, tell) =>
      new ProjectsRepository(db).setStatus(projectId, ['pending_review'], 'published', {}, tell),
  },
};

for (const [name, { after, act }] of Object.entries(DECISIONS)) {
  test(
    `the deletion does not deadlock when ${name} at the same moment`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool } = await scratchPostgres(t);
      const one = async (statement: string, params: unknown[] = []) =>
        (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
      const owner = await one(`insert into identity.users (phone) values ($1) returning id`, [
        PHONE,
      ]);
      const staff = await one(
        `insert into identity.users (phone) values ('+919800000904') returning id`,
      );
      const reporter = await one(
        `insert into identity.users (phone) values ('+919800000905') returning id`,
      );
      const listingId = await one(
        `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title, property_type, locality_public, city, state, relationship, monthly_rent_paise)
         values ('PROP-LOCK', $1, 'rent', 'published', 'Flat', 'apartment', 'Vidyanagar', 'Hubballi', 'Karnataka', 'owner', 1500000) returning id`,
        [owner],
      );
      await pool.query(
        `insert into estate.listing_reports (listing_id, reporter_user_id, reason) values ($1, $2, 'wrong_info')`,
        [listingId, reporter],
      );
      const projectId = await one(
        `with b as (insert into estate.builders (slug, name, managed_by_user_id) values ('b', 'B', $1) returning id)
         insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status, name, locality_public, city, state, rera_number, rera_state)
         select 'PRJ-LOCK', id, $1, 'pending_review', 'ready', 'Towers', 'Vidyanagar', 'Hubballi', 'Karnataka', 'PRM/KA/RERA/1', 'Karnataka' from b returning id`,
        [owner],
      );
      const tell: Tell = async (tx) => {
        await tx.execute(
          `insert into notifications.notifications (user_id, kind, title, body) values ('${owner}', 'listing_rejected', 'T', 'B')`,
        );
      };

      let during!: Promise<unknown>;
      const erasure = db.transaction(async (tx) => {
        // As identity's eraseAccount does before any module's part.
        await tx.execute(`select 1 from identity.users where id = '${owner}' for update`);
        during = act(db as never, { listingId, projectId, staff }, tell);
        during.catch(() => undefined);
        for (let tries = 0; tries < 50; tries += 1) {
          const waiting = await pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (waiting.rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await eraseEstateAccount(tx as never, owner, PHONE);
        await tx.execute(`update identity.users set disabled_at = now() where id = '${owner}'`);
      });

      // `during` exists only once the erasure has run.
      const [erased] = await Promise.allSettled([erasure]);
      const [decided] = await Promise.allSettled([during]);
      assert.equal(erased.status, 'fulfilled');
      assert.deepEqual(decided, { status: 'fulfilled', value: after });
      const notices = await pool.query('select 1 from notifications.notifications');
      assert.equal(notices.rowCount, 0);
    },
  );
}
