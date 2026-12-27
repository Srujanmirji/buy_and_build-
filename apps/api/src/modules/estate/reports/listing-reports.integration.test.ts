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
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { ListingReportsRepository, REPORTS_TO_HIDE } from './listing-reports.repository.js';
import { ListingReportsService } from './listing-reports.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Reports, the threshold that hides a listing, and the admin's decision —
 * against real migrations and Postgres, where the threshold and the
 * one-report-per-person rule actually live.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000040;
  const user = async (admin = false) =>
    (await pg.query<{ id: string }>(
      admin
        ? `insert into identity.users (phone, role) values ($1, 'admin') returning id`
        : `insert into identity.users (phone) values ($1) returning id`,
      [`+91${(phone += 1)}`],
    )).rows[0]!.id;

  const poster = await user();
  const admin = await user(true);
  const estate = new EstateService(new EstateRepository(db as never));
  const listing = await estate.submit(
    {
      title: '2 BHK near Vidyanagar',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      monthlyRentPaise: 15_000_00,
    },
    poster,
  );
  const audit: { action: string }[] = [];
  const reports = new ListingReportsService(
    new ListingReportsRepository(db as never),
    { record: async (entry) => void audit.push({ action: entry.action }) },
    new NotificationsService(new NotificationsRepository()),
  );

  const isPublic = async () =>
    (await estate.search({ city: 'Hubballi' })).items.some((item) => item.id === listing.id);
  const inbox = async () =>
    (await pg.query<{ user_id: string; kind: string; title: string; body: string }>(
      'select user_id, kind, title, body from notifications.notifications order by created_at',
    )).rows;

  return { pg, user, poster, admin, listing, reports, audit, isPublic, inbox };
}

test('a report is received, and a second one from the same person changes nothing', async () => {
  const { user, listing, reports, pg } = await setup();
  const buyer = await user();

  assert.deepEqual(
    await reports.report(listing.listingCode, buyer, { reason: 'listed_by_broker', note: ' Asked me for brokerage ' }),
    { status: 'received' },
  );
  assert.deepEqual(await reports.report(listing.listingCode, buyer, { reason: 'wrong_info' }), {
    status: 'already_reported',
  });

  const { rows } = await pg.query<{ reason: string; note: string }>(
    'select reason, note from estate.listing_reports',
  );
  assert.deepEqual(rows, [{ reason: 'listed_by_broker', note: 'Asked me for brokerage' }]);
});

test('the poster cannot report their own listing', async () => {
  const { poster, listing, reports } = await setup();

  await assert.rejects(reports.report(listing.listingCode, poster, { reason: 'sold_or_rented' }), {
    code: 'CANNOT_REPORT_OWN_LISTING',
  });
});

test('an unknown or hidden listing cannot be reported', async () => {
  const { user, pg, listing, reports } = await setup();
  const buyer = await user();

  await assert.rejects(reports.report('PROP-2026-000000', buyer, { reason: 'wrong_info' }), {
    code: 'LISTING_NOT_FOUND',
  });

  await pg.query(`update estate.listings set status = 'paused' where id = $1`, [listing.id]);
  await assert.rejects(reports.report(listing.listingCode, buyer, { reason: 'wrong_info' }), {
    code: 'LISTING_NOT_FOUND',
  });
});

test(`${REPORTS_TO_HIDE} different people hide the listing and the poster is told — without who or why`, async () => {
  const { user, poster, listing, reports, isPublic, inbox } = await setup();

  for (let index = 0; index < REPORTS_TO_HIDE - 1; index += 1) {
    await reports.report(listing.listingCode, await user(), { reason: 'sold_or_rented' });
  }
  assert.equal(await isPublic(), true, 'still listed one report short of the threshold');
  assert.deepEqual(await inbox(), []);

  const last = await reports.report(listing.listingCode, await user(), { reason: 'sold_or_rented' });

  assert.deepEqual(last, { status: 'received' }, 'the reporter is not told they tipped it over');
  assert.equal(await isPublic(), false);
  const [told] = await inbox();
  assert.equal(told?.user_id, poster);
  assert.equal(told?.kind, 'listing_paused');
  assert.doesNotMatch(`${told?.title} ${told?.body}`, /sold|rented|broker/i);
});

test('the same person reporting three times does not hide anything', async () => {
  const { user, listing, reports, isPublic } = await setup();
  const buyer = await user();

  for (const reason of ['wrong_info', 'sold_or_rented', 'listed_by_broker'] as const) {
    await reports.report(listing.listingCode, buyer, { reason });
  }

  assert.equal(await isPublic(), true);
});

test('admins see reported listings with counts per reason and the notes', async () => {
  const { user, listing, reports } = await setup();
  await reports.report(listing.listingCode, await user(), { reason: 'listed_by_broker', note: 'Agent answered' });
  await reports.report(listing.listingCode, await user(), { reason: 'listed_by_broker' });
  await reports.report(listing.listingCode, await user(), { reason: 'wrong_info', note: 'No lift' });

  const [summary] = await reports.openReports();

  assert.equal(summary?.listingCode, listing.listingCode);
  assert.equal(summary?.isHidden, true);
  assert.equal(summary?.openReports, 3);
  assert.deepEqual(summary?.reasons, { listed_by_broker: 2, sold_or_rented: 0, wrong_info: 1, not_genuine: 0, abusive: 0 });
  assert.deepEqual(summary?.notes, ['Agent answered', 'No lift']);
});

test('dismissing puts a hidden listing back and tells the poster', async () => {
  const { user, admin, poster, listing, reports, isPublic, inbox, audit } = await setup();
  for (let index = 0; index < REPORTS_TO_HIDE; index += 1) {
    await reports.report(listing.listingCode, await user(), { reason: 'wrong_info' });
  }

  const result = await reports.resolve(listing.id, { decision: 'dismiss' }, admin);

  assert.deepEqual(result, { listingCode: listing.listingCode, status: 'published', reportsClosed: 3 });
  assert.equal(await isPublic(), true);
  assert.deepEqual(
    (await inbox()).map((row) => [row.user_id, row.kind]),
    [[poster, 'listing_paused'], [poster, 'listing_restored']],
  );
  assert.equal(audit[0]?.action, 'listing.reports_dismissed');
  assert.deepEqual(await reports.openReports(), []);
});

test('dismissing reports on a listing that was never hidden tells nobody', async () => {
  const { user, admin, listing, reports, isPublic, inbox } = await setup();
  await reports.report(listing.listingCode, await user(), { reason: 'wrong_info' });

  await reports.resolve(listing.id, { decision: 'dismiss' }, admin);

  assert.equal(await isPublic(), true);
  assert.deepEqual(await inbox(), [], 'the poster never knew, so there is nothing to undo');
});

test('taking a listing down needs a note, rejects it, and the poster reads the note', async () => {
  const { user, admin, poster, listing, reports, isPublic, inbox, pg } = await setup();
  await reports.report(listing.listingCode, await user(), { reason: 'listed_by_broker' });

  await assert.rejects(reports.resolve(listing.id, { decision: 'take_down' }, admin), {
    code: 'FEEDBACK_REQUIRED',
  });

  await reports.resolve(
    listing.id,
    { decision: 'take_down', reviewerFeedback: 'This flat is being let through an agent.' },
    admin,
  );

  assert.equal(await isPublic(), false);
  const { rows } = await pg.query<{ status: string }>('select status from estate.listings where id = $1', [
    listing.id,
  ]);
  assert.equal(rows[0]?.status, 'rejected');
  const [told] = await inbox();
  assert.equal(told?.user_id, poster);
  assert.equal(told?.kind, 'listing_rejected');
  // It was live, so "not approved" would be the wrong story.
  assert.equal(told?.title, 'Listing taken down');
  assert.match(told?.body ?? '', /^".+" is off the site\. You can post it again once this is fixed: This flat is being let through an agent\.$/);
});

test('a listing with no open reports cannot be resolved', async () => {
  const { admin, listing, reports } = await setup();

  await assert.rejects(reports.resolve(listing.id, { decision: 'dismiss' }, admin), {
    code: 'NO_OPEN_REPORTS',
  });
});

test('after a dismissal, the same person may report the listing again', async () => {
  // The unique index covers open reports only: a dismissal is not a promise
  // that the listing stays fine forever.
  const { user, admin, listing, reports } = await setup();
  const buyer = await user();
  await reports.report(listing.listingCode, buyer, { reason: 'wrong_info' });
  await reports.resolve(listing.id, { decision: 'dismiss' }, admin);

  assert.deepEqual(await reports.report(listing.listingCode, buyer, { reason: 'sold_or_rented' }), {
    status: 'received',
  });
});

test('people whose reports were dismissed cannot hide the listing again, though the admin still sees them', async () => {
  const { user, admin, listing, reports, isPublic } = await setup();
  const reporters = [];
  for (let index = 0; index < REPORTS_TO_HIDE; index += 1) reporters.push(await user());
  for (const reporter of reporters) await reports.report(listing.listingCode, reporter, { reason: 'wrong_info' });
  assert.equal(await isPublic(), false);
  await reports.resolve(listing.id, { decision: 'dismiss' }, admin);

  for (const reporter of reporters) {
    assert.deepEqual(await reports.report(listing.listingCode, reporter, { reason: 'wrong_info' }), {
      status: 'received',
    });
  }

  assert.equal(await isPublic(), true, 'the same accounts cannot hide it again');
  const [summary] = await reports.openReports();
  assert.equal(summary?.openReports, REPORTS_TO_HIDE, 'their new reports still reach the admin');

  // New people still count, and together with nobody else they can hide it.
  for (let index = 0; index < REPORTS_TO_HIDE; index += 1) {
    await reports.report(listing.listingCode, await user(), { reason: 'wrong_info' });
  }
  assert.equal(await isPublic(), false);
});

test('admins see what they are judging: the details and live photos, never the private address or number', async () => {
  const { pg, user, listing, reports } = await setup();
  await pg.query(
    `update estate.listings set description = 'Quiet lane, no brokerage.', exact_address_private = 'House 7', secondary_phone = '+919800009999' where id = $1`,
    [listing.id],
  );
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, is_cover, removed_at, removed_reason)
     values ($1, 'photo', '/v1/listings/photos/live', true, null, null),
            ($1, 'photo', '/v1/listings/photos/gone', false, now(), 'Wrong house')`,
    [listing.id],
  );
  for (let index = 0; index < REPORTS_TO_HIDE; index += 1) {
    await reports.report(listing.listingCode, await user(), { reason: 'wrong_info' });
  }

  const [summary] = await reports.openReports();

  assert.equal(summary?.isHidden, true);
  assert.equal(summary?.details?.description, 'Quiet lane, no brokerage.');
  assert.equal(summary?.details?.monthlyRentPaise, 15_000_00);
  assert.deepEqual(summary?.photos?.map((photo) => photo.url), ['/v1/listings/photos/live']);
  assert.equal(summary?.video, null);
  assert.equal(summary?.voiceOver, null);
  assert.doesNotMatch(JSON.stringify(summary), /House 7|98000/);
});
