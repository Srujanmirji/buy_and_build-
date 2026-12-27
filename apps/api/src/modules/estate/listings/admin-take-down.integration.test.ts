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
 * A fraud complaint by phone or email has no buyer reports behind it, so an
 * admin needs to take down any listing the public can reach (or could again),
 * with a reason the owner reads, an audit row, and any open reports closed.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const REASON = 'The owner of this flat says it was listed without their consent.';

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000500;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  const poster = await user();
  const admin = await user();

  const audit: { action: string; subjectId: string; detail: Record<string, unknown> }[] = [];
  const estate = new EstateService(
    new EstateRepository(db as never),
    {
      record: async (entry) =>
        void audit.push({
          action: entry.action,
          subjectId: entry.subjectId,
          detail: entry.detail as Record<string, unknown>,
        }),
    },
    new NotificationsService(new NotificationsRepository()),
    {
      async awardForApprovedListing() {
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

  const setStatus = (status: string) =>
    pg.query('update estate.listings set status = $1 where id = $2', [status, listing.id]);

  const row = async () =>
    (
      await pg.query<{
        status: string;
        reviewer_feedback: string | null;
        reviewed_by: string | null;
      }>('select status, reviewer_feedback, reviewed_by from estate.listings where id = $1', [
        listing.id,
      ])
    ).rows[0]!;

  const notices = async () =>
    (
      await pg.query<{ kind: string; title: string; body: string; link: string }>(
        'select kind, title, body, link from notifications.notifications where user_id = $1',
        [poster],
      )
    ).rows;

  return { pg, estate, listing, poster, admin, user, audit, setStatus, row, notices };
}

test('taking down a reviewed listing tells the owner once and writes one audit row', async () => {
  const { estate, listing, admin, audit, row, notices } = await setup();
  await estate.moderate(listing.id, { decision: 'approve' }, admin);
  audit.length = 0;
  const before = (await notices()).length;

  const result = await estate.takeDown(listing.id, { reason: `  ${REASON}  ` }, admin);

  assert.equal(result.status, 'rejected');
  assert.deepEqual(await row(), {
    status: 'rejected',
    reviewer_feedback: REASON,
    reviewed_by: admin,
  });

  const after = await notices();
  assert.equal(after.length, before + 1);
  assert.deepEqual(
    after.filter((notice) => notice.kind === 'listing_rejected'),
    [
      {
        kind: 'listing_rejected',
        title: 'Listing taken down',
        body: `"${listing.title}" is off the site. You can post it again once this is fixed: ${REASON}`,
        link: '/sell/listed',
      },
    ],
  );

  assert.deepEqual(audit, [
    {
      action: 'listing.taken_down_by_admin',
      subjectId: listing.listingCode,
      detail: {
        listingCode: listing.listingCode,
        previousStatus: 'published',
        reportsClosed: 0,
        reviewerFeedback: REASON,
      },
    },
  ]);
});

test('a listing hidden by three reports has every open report closed with it', async () => {
  const { pg, estate, listing, admin, user, setStatus, audit } = await setup();
  // An earlier report another admin already dismissed keeps its own outcome.
  const earlierAdmin = await user();
  await pg.query(
    `insert into estate.listing_reports
       (listing_id, reporter_user_id, reason, resolved_at, resolved_by, resolution)
     values ($1, $2, 'wrong_info', now(), $3, 'dismissed')`,
    [listing.id, await user(), earlierAdmin],
  );
  for (let i = 0; i < 3; i += 1) {
    await pg.query(
      `insert into estate.listing_reports (listing_id, reporter_user_id, reason) values ($1, $2, 'wrong_info')`,
      [listing.id, await user()],
    );
  }
  await setStatus('under_review');

  await estate.takeDown(listing.id, { reason: REASON }, admin);

  const reports = (
    await pg.query<{ resolution: string | null; resolved_by: string | null; resolved: boolean }>(
      `select resolution, resolved_by, resolved_at is not null as resolved
       from estate.listing_reports where listing_id = $1`,
      [listing.id],
    )
  ).rows;
  assert.deepEqual(
    reports.filter((report) => report.resolution === 'dismissed'),
    [{ resolution: 'dismissed', resolved_by: earlierAdmin, resolved: true }],
  );
  const closed = reports.filter((report) => report.resolution !== 'dismissed');
  assert.equal(closed.length, 3);
  for (const report of closed) {
    assert.deepEqual(report, { resolution: 'taken_down', resolved_by: admin, resolved: true });
  }
  assert.equal(audit[0]?.detail.previousStatus, 'under_review');
  assert.equal(audit[0]?.detail.reportsClosed, 3);
});

for (const status of ['paused', 'unavailable', 'expired']) {
  test(`a ${status} listing can be taken down, so it cannot come back`, async () => {
    const { estate, listing, poster, admin, setStatus, row } = await setup();
    await setStatus(status);

    await estate.takeDown(listing.id, { reason: REASON }, admin);

    // The owner's own way back from a pause is closed too.
    await assert.rejects(estate.setPaused(listing.id, poster, { isPaused: false }));
    assert.equal((await row()).status, 'rejected');
  });
}

for (const status of ['draft', 'rejected', 'archived']) {
  test(`a ${status} listing is refused and left as it was`, async () => {
    const { estate, listing, admin, setStatus, row, notices, audit } = await setup();
    await setStatus(status);
    const before = (await notices()).length;

    await assert.rejects(estate.takeDown(listing.id, { reason: REASON }, admin), {
      code: 'LISTING_NOT_LIVE',
    });

    assert.equal((await row()).status, status);
    assert.equal((await notices()).length, before);
    assert.deepEqual(audit, []);
  });
}

test('a second take-down is refused and tells the owner nothing more', async () => {
  const { estate, listing, admin, notices, audit } = await setup();
  await estate.takeDown(listing.id, { reason: REASON }, admin);
  const before = (await notices()).length;

  await assert.rejects(estate.takeDown(listing.id, { reason: 'Again.' }, admin), {
    code: 'LISTING_NOT_LIVE',
  });

  assert.equal((await notices()).length, before);
  assert.equal(audit.length, 1);
});

test('an empty reason is refused before anything changes', async () => {
  const { estate, listing, admin, row, audit } = await setup();

  await assert.rejects(estate.takeDown(listing.id, { reason: '   ' }, admin), {
    code: 'FEEDBACK_REQUIRED',
  });

  assert.equal((await row()).status, 'published');
  assert.deepEqual(audit, []);
});

test('the public page is gone once the listing is taken down', async () => {
  const { estate, listing, admin } = await setup();
  await estate.findPublic(listing.listingCode);

  await estate.takeDown(listing.id, { reason: REASON }, admin);

  await assert.rejects(estate.findPublic(listing.listingCode), { code: 'LISTING_NOT_FOUND' });
});
