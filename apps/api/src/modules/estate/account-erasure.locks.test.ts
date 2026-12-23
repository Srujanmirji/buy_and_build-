import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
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

const PHOTO_ACTIONS = {
  'the owner picks a cover': (r: EstateRepository, listingId: string, photoId: string) =>
    r.setCoverPhoto(listingId, photoId),
  'the owner removes a photo': (r: EstateRepository, listingId: string, photoId: string) =>
    r.removePhoto(listingId, photoId),
  'the owner deletes the listing': (
    r: EstateRepository,
    listingId: string,
    _photoId: string,
    owner: string,
  ) => r.deleteOwned(listingId, owner),
  'a moderator removes a photo': (
    r: EstateRepository,
    listingId: string,
    photoId: string,
    owner: string,
  ) => r.removePhotoByAdmin(listingId, photoId, owner, 'Not this property'),
};

for (const [name, action] of Object.entries(PHOTO_ACTIONS)) {
  test(
    `the deletion does not deadlock when ${name} at the same moment`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool, owner, listingId } = await setup(t);
      const photo = await pool.query<{ id: string }>(
        `insert into estate.listing_media (listing_id, kind, url, storage_key)
         values ($1, 'photo', '/v1/x', 'listings/a.jpg') returning id`,
        [listingId],
      );

      let during!: Promise<unknown>;
      const erasure = db.transaction(async (tx) => {
        await tx.execute(`select 1 from identity.users where id = '${owner}' for update`);
        // The erasure is part-way: the photo is deleted, the listing not yet touched.
        await tx.execute(`delete from estate.listing_media where listing_id = '${listingId}'`);
        during = action(new EstateRepository(db as never), listingId, photo.rows[0]!.id, owner);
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
      const [acted] = await Promise.allSettled([during]);
      assert.deepEqual([erased.status, acted.status], ['fulfilled', 'fulfilled']);
    },
  );
}

for (const kind of ['replacement video', 'project photo'] as const) {
  test(
    `the deletion does not deadlock with a ${kind} change at the same moment`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool, owner, listingId, projectId } = await setup(t);
      const isVideo = kind === 'replacement video';
      // What the change touches first, then what it touches second.
      const rows = isVideo
        ? await pool.query<{ id: string }>(
            `insert into estate.listing_media (listing_id, kind, url, storage_key)
             values ($1, 'video', '', 'uploads/new.mp4'), ($1, 'video', '/v1/x', 'listings/old.mp4') returning id`,
            [listingId],
          )
        : await pool.query<{ id: string }>(
            `insert into estate.project_media (project_id, kind, url, storage_key, content_type, size_bytes, is_cover, sort_order)
             values ($1, 'photo', '/v1/x', 'projects/a.jpg', 'image/jpeg', 1, true, 0),
                    ($1, 'photo', '/v1/x', 'projects/b.jpg', 'image/jpeg', 1, false, 1) returning id`,
            [projectId],
          );
      const [first, second] = rows.rows.map((row) => row.id);

      let during!: Promise<unknown>;
      const erasure = db.transaction(async (tx) => {
        await tx.execute(`select 1 from identity.users where id = '${owner}' for update`);
        // The erasure is part-way: it reached the second row before the first.
        const table = isVideo ? 'listing_media' : 'project_media';
        await tx.execute(`delete from estate.${table} where id = '${second}'`);
        during = isVideo
          ? new EstateRepository(db as never).finishVideo(
              first!,
              listingId,
              'listings/new.mp4',
              '/v1/y',
            )
          : new ProjectsRepository(db as never).removeMedia(projectId, first!);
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

      const [erased] = await Promise.allSettled([erasure]);
      const [acted] = await Promise.allSettled([during]);
      assert.equal(erased.status, 'fulfilled');
      // Null is what makes the video's caller remove the file it had just stored.
      assert.deepEqual(acted, { status: 'fulfilled', value: null });
    },
  );
}

test(
  'the deletion does not deadlock with an alert to the people who saved a listing',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool, owner, listingId } = await setup(t);
    const saver = async (phone: string) => {
      const { rows } = await pool.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [phone],
      );
      await pool.query(
        `insert into estate.shortlisted_listings (user_id, listing_id) values ($1, $2)`,
        [rows[0]!.id, listingId],
      );
      return rows[0]!.id;
    };
    const leaving = await saver('+919800000903');
    const staying = await saver('+919800000904');

    let telling!: Promise<number>;
    let waited = false;
    const erasure = db.transaction(async (tx) => {
      await tx.execute(`select 1 from identity.users where id = '${leaving}' for update`);
      telling = new EstateRepository(db as never).notifySavers(
        listingId,
        owner,
        [],
        'price_drop',
        (executor, userIds) =>
          new NotificationsRepository().insertMany(
            executor,
            userIds.map((userId) => ({
              userId,
              kind: 'service_update' as const,
              title: 'Price dropped',
              body: 'A saved listing costs less now.',
              link: null,
              dedupeKey: null,
            })),
          ),
      );
      telling.catch(() => undefined);
      for (let tries = 0; tries < 250 && !waited; tries += 1) {
        const waiting = await pool.query(
          `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
        );
        waited = Boolean(waiting.rowCount);
        if (!waited) await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await eraseEstateAccount(tx as never, leaving, '+919800000903');
      await tx.execute(`update identity.users set disabled_at = now() where id = '${leaving}'`);
    });

    const [erased] = await Promise.allSettled([erasure]);
    const [told] = await Promise.allSettled([telling]);
    assert.ok(waited, 'the alert should have waited on the account');
    assert.equal(erased.status, 'fulfilled');
    assert.deepEqual(told, { status: 'fulfilled', value: 1 });
    const { rows } = await pool.query('select user_id from notifications.notifications');
    assert.deepEqual(rows, [{ user_id: staying }]);
  },
);
