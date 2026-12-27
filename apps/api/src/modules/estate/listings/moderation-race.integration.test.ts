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
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * A moderator's decision lands only on the listing they actually looked at.
 *
 * `moderate` reads the listing, then writes the decision. Anything that
 * happens in between (buyer reports hiding it, the owner pausing it, a second
 * moderator deciding first) must win: "Keep" must not quietly put a hidden or
 * paused listing back in search.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

/** Runs `between` after the review read and before the decision is written. */
class RacingRepository extends EstateRepository {
  between: (() => Promise<void>) | undefined;

  override async findAwaitingReview(id: string) {
    const row = await super.findAwaitingReview(id);
    const between = this.between;
    this.between = undefined;
    await between?.();
    return row;
  }
}

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000300;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  const poster = await user();
  const admin = await user();
  const secondAdmin = await user();

  const repository = new RacingRepository(db as never);
  const audit: { action: string }[] = [];
  const awards: string[] = [];
  const estate = new EstateService(
    repository,
    { record: async (entry) => void audit.push({ action: entry.action }) },
    new NotificationsService(new NotificationsRepository()),
    {
      async awardForApprovedListing(listingId) {
        awards.push(listingId);
        return { paid: false as const, reason: 'no_referral_code' as const };
      },
    },
  );

  const listing = await estate.submit(
    {
      title: '2 BHK in Vidyanagar',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 4_500_000_000,
      builtUpAreaSqft: 1100,
      totalFloors: 4,
      propertyFloor: 2,
    },
    poster,
  );

  const state = async () =>
    (
      await pg.query<{ status: string; reviewed_by: string | null }>(
        'select status, reviewed_by from estate.listings where id = $1',
        [listing.id],
      )
    ).rows[0]!;

  const reviewNotices = async () =>
    Number(
      (
        await pg.query<{ n: string }>(
          `select count(*) as n from notifications.notifications
           where user_id = $1 and kind in ('listing_approved', 'listing_rejected')`,
          [poster],
        )
      ).rows[0]!.n,
    );

  return {
    pg,
    poster,
    admin,
    secondAdmin,
    repository,
    estate,
    audit,
    awards,
    listing,
    state,
    reviewNotices,
  };
}

// The write-side refusal, not the earlier read: the read saw the listing in the queue.
const NOT_PENDING = { code: 'LISTING_NOT_PENDING', message: /no longer waiting for review/ };

test('Keep does not re-publish a listing that buyer reports hid while the moderator was looking', async () => {
  const { pg, admin, repository, estate, audit, awards, listing, state, reviewNotices } =
    await setup();

  // What reaching the report threshold does (listing-reports.repository.ts).
  repository.between = async () => {
    await pg.query(`update estate.listings set status = 'under_review' where id = $1`, [
      listing.id,
    ]);
  };

  await assert.rejects(estate.moderate(listing.id, { decision: 'approve' }, admin), NOT_PENDING);

  assert.equal((await state()).status, 'under_review');
  assert.equal((await state()).reviewed_by, null);
  assert.equal(await reviewNotices(), 0);
  assert.deepEqual(audit, []);
  assert.deepEqual(awards, []);
});

test("Keep does not undo the owner's pause", async () => {
  const { poster, admin, repository, estate, listing, state } = await setup();

  repository.between = async () => {
    await estate.setPaused(listing.id, poster, { isPaused: true });
  };

  await assert.rejects(estate.moderate(listing.id, { decision: 'approve' }, admin), NOT_PENDING);

  assert.equal((await state()).status, 'paused');
});

test('a take-down that loses the race to the owner marking it sold changes nothing', async () => {
  const { poster, admin, repository, estate, listing, state, reviewNotices } = await setup();

  repository.between = async () => {
    await estate.setAvailability(listing.id, poster, { isAvailable: false });
  };

  await assert.rejects(
    estate.moderate(
      listing.id,
      { decision: 'reject', reviewerFeedback: 'Photos are not of this flat.' },
      admin,
    ),
    NOT_PENDING,
  );

  assert.equal((await state()).status, 'unavailable');
  assert.equal(await reviewNotices(), 0);
});

test('when two moderators decide at once, only the first decision counts', async () => {
  const { admin, secondAdmin, repository, estate, audit, awards, listing, state, reviewNotices } =
    await setup();

  // The second moderator keeps it while the first is still deciding.
  repository.between = async () => {
    await estate.moderate(listing.id, { decision: 'approve' }, secondAdmin);
  };

  await assert.rejects(
    estate.moderate(
      listing.id,
      { decision: 'reject', reviewerFeedback: 'Duplicate of another listing.' },
      admin,
    ),
    NOT_PENDING,
  );

  const after = await state();
  assert.equal(after.status, 'published');
  assert.equal(after.reviewed_by, secondAdmin);
  assert.equal(await reviewNotices(), 1);
  assert.deepEqual(audit, [{ action: 'listing.kept' }]);
  assert.equal(awards.length, 1);
});

test('with nothing in between, Keep stamps the listing reviewed and tells the owner once', async () => {
  const { admin, estate, audit, awards, listing, state, reviewNotices } = await setup();

  const result = await estate.moderate(listing.id, { decision: 'approve' }, admin);

  assert.equal(result.listing.status, 'published');
  assert.equal((await state()).reviewed_by, admin);
  assert.equal(await reviewNotices(), 1);
  assert.deepEqual(audit, [{ action: 'listing.kept' }]);
  assert.deepEqual(awards, [listing.id]);
});

for (const [status, title] of [
  ['published', 'Listing taken down'],
  ['pending_review', 'Listing not approved'],
] as const) {
  test(`rejecting a ${status} listing tells the owner "${title}"`, async () => {
    const { pg, admin, estate, listing } = await setup();
    await pg.query(`update estate.listings set status = $2 where id = $1`, [listing.id, status]);

    await estate.moderate(
      listing.id,
      { decision: 'reject', reviewerFeedback: 'Photos are not of this flat.' },
      admin,
    );

    const { rows } = await pg.query<{ title: string }>(
      `select title from notifications.notifications where kind = 'listing_rejected'`,
    );
    assert.deepEqual(rows, [{ title }]);
  });
}
