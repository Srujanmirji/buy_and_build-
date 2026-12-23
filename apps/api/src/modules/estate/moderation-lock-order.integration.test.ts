import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { eraseNotificationsAccount } from '../notifications/account-erasure.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { eraseEstateAccount } from './account-erasure.js';
import { EstateRepository } from './listings/listings.repository.js';
import { EstateService } from './listings/listings.service.js';
import { ProjectsRepository } from './projects/projects.repository.js';
import { ProjectsService } from './projects/projects.service.js';
import { ListingReportsRepository, REPORTS_TO_HIDE } from './reports/listing-reports.repository.js';
import { ListingReportsService } from './reports/listing-reports.service.js';

/**
 * Account deletion locks the owner's account and then their listings and
 * projects. Whatever changes one of those and tells its owner must lock in the
 * same order, or Postgres stops one of the two with a deadlock.
 *
 * PGlite has one connection, so nothing can deadlock here: this checks the
 * order of the statements. moderation.locks.test.ts races the two for real.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

const REASON = 'Photos belong to another property.';
const LIVE = {
  status: 'published',
  reviewed_at: null,
  confirmed_at: new Date(),
  expiry_reminded_at: null,
};
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

async function setup(listingRow: Partial<Record<keyof typeof LIVE, unknown>> = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const sent: { query: string; params: unknown[] }[] = [];
  const db = drizzle(pg, {
    logger: { logQuery: (query, params) => void sent.push({ query, params }) },
  });
  await migrate(db, { migrationsFolder });

  let phone = 9800000700;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;
  const owner = await user();
  const admin = await user();

  const row = { ...LIVE, ...listingRow };
  const listingId = (
    await pg.query<{ id: string }>(
      `insert into estate.listings (listing_code, posted_by_user_id, purpose, title, property_type, locality_public,
         city, state, relationship, monthly_rent_paise, published_at, status, reviewed_at, confirmed_at, expiry_reminded_at)
       values ('PROP-2026-000001', $1, 'rent', 'Flat', 'apartment', 'Vidyanagar', 'Hubballi', 'Karnataka', 'owner',
         1500000, now(), $2, $3, $4, $5) returning id`,
      [owner, row.status, row.reviewed_at, row.confirmed_at, row.expiry_reminded_at],
    )
  ).rows[0]!.id;
  const projectId = (
    await pg.query<{ id: string }>(
      `with b as (insert into estate.builders (slug, name, managed_by_user_id) values ('b', 'B', $1) returning id)
       insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status, name,
         locality_public, city, state, rera_number, rera_state)
       select 'PRJ-2026-000001', id, $1, 'pending_review', 'ready', 'Towers', 'Vidyanagar', 'Hubballi', 'Karnataka',
         'PRM/KA/RERA/1', 'Karnataka' from b returning id`,
      [owner],
    )
  ).rows[0]!.id;

  const audited: string[] = [];
  const audit = { record: async (entry: { action: string }) => void audited.push(entry.action) };
  const notifications = new NotificationsService(new NotificationsRepository());
  const estate = new EstateService(new EstateRepository(db as never), audit, notifications, {
    awardForApprovedListing: async () => ({
      paid: false as const,
      reason: 'no_referral_code' as const,
    }),
  });
  const reports = new ListingReportsService(
    new ListingReportsRepository(db as never),
    audit,
    notifications,
  );
  const projects = new ProjectsService(
    new ProjectsRepository(db as never),
    {} as never,
    async () => true,
    notifications,
    audit,
  );

  const report = async (times: number) => {
    for (let i = 0; i < times; i += 1) {
      await reports.report('PROP-2026-000001', await user(), { reason: 'wrong_info' });
    }
  };
  const deleteOwner = () =>
    new IdentityRepository(db as never).eraseAccount(owner, async (tx, account) => {
      const keys = await eraseEstateAccount(tx, account.id, account.phone);
      await eraseNotificationsAccount(tx, account.id);
      return keys;
    });
  const notices = async () =>
    (await pg.query('select 1 from notifications.notifications where user_id = $1', [owner])).rows
      .length;
  const status = async () =>
    (
      await pg.query<{ status: string }>('select status from estate.listings where id = $1', [
        listingId,
      ])
    ).rows[0]!.status;

  return {
    pg,
    sent,
    owner,
    admin,
    listingId,
    projectId,
    audited,
    estate,
    reports,
    projects,
    report,
    deleteOwner,
    notices,
    status,
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const ACTIONS: {
  name: string;
  listing?: Parameters<typeof setup>[0];
  before?: (s: Setup) => Promise<unknown>;
  act: (s: Setup) => Promise<unknown>;
}[] = [
  {
    name: 'an admin take-down',
    act: (s) => s.estate.takeDown(s.listingId, { reason: REASON }, s.admin),
  },
  {
    name: 'approving a listing',
    act: (s) => s.estate.moderate(s.listingId, { decision: 'approve' }, s.admin),
  },
  {
    name: 'rejecting a listing',
    act: (s) =>
      s.estate.moderate(s.listingId, { decision: 'reject', reviewerFeedback: REASON }, s.admin),
  },
  {
    name: 'the report that hides a listing',
    before: (s) => s.report(REPORTS_TO_HIDE - 1),
    act: (s) => s.report(1),
  },
  {
    name: 'a take-down after reports',
    before: (s) => s.report(1),
    act: (s) =>
      s.reports.resolve(s.listingId, { decision: 'take_down', reviewerFeedback: REASON }, s.admin),
  },
  {
    name: 'dismissing the reports that hid a listing',
    before: (s) => s.report(REPORTS_TO_HIDE),
    act: (s) => s.reports.resolve(s.listingId, { decision: 'dismiss' }, s.admin),
  },
  {
    name: 'an expiry reminder',
    listing: { confirmed_at: daysAgo(55) },
    act: (s) => s.estate.expireStaleListings(),
  },
  {
    name: 'an expiry',
    listing: { confirmed_at: daysAgo(70), expiry_reminded_at: daysAgo(10) },
    act: (s) => s.estate.expireStaleListings(),
  },
  {
    name: 'a project decision',
    act: (s) => s.projects.moderate(s.projectId, { decision: 'approve' }, s.admin),
  },
];

for (const { name, listing, before, act } of ACTIONS) {
  test(`${name} locks the owner's account before what they posted`, async () => {
    const s = await setup(listing);
    await before?.(s);
    s.sent.length = 0;

    await act(s);

    const account = s.sent.findIndex(
      ({ query, params }) =>
        /from "identity"\."users" .*for share/.test(query) && params.includes(s.owner),
    );
    const posted = s.sent.findIndex(({ query }) =>
      /^update "estate"\."(listings|projects)"|from "estate"\."(listings|projects)" .*for update/.test(
        query,
      ),
    );
    const notice = s.sent.findIndex(({ query }) =>
      query.startsWith('insert into "notifications"."notifications"'),
    );
    const order = `account ${account}, listing or project ${posted}, notice ${notice}`;
    assert.ok(account >= 0 && account < posted && posted < notice, order);
  });
}

test('a listing whose owner deleted their account is already down, and the owner is not written to', async () => {
  const s = await setup();
  await s.deleteOwner();

  await assert.rejects(s.estate.takeDown(s.listingId, { reason: REASON }, s.admin), {
    code: 'LISTING_NOT_LIVE',
  });
  await assert.rejects(s.estate.moderate(s.listingId, { decision: 'approve' }, s.admin), {
    code: 'LISTING_NOT_PENDING',
  });
  await assert.rejects(s.projects.moderate(s.projectId, { decision: 'approve' }, s.admin), {
    code: 'PROJECT_NOT_PENDING',
  });

  assert.equal(await s.status(), 'archived');
  assert.deepEqual(s.audited, []);
  assert.equal(await s.notices(), 0);
});

test('reports on a deleted owner’s listing can still end in a take-down, with no notice', async () => {
  const s = await setup();
  await s.report(1);
  await s.deleteOwner();

  const result = await s.reports.resolve(
    s.listingId,
    { decision: 'take_down', reviewerFeedback: REASON },
    s.admin,
  );

  assert.deepEqual(result, {
    listingCode: 'PROP-2026-000001',
    status: 'rejected',
    reportsClosed: 1,
  });
  assert.deepEqual(s.audited, ['listing.taken_down_after_reports']);
  assert.equal(await s.notices(), 0);
});

test('a suspended owner is still told, as staff can restore the account', async () => {
  const s = await setup();
  await s.report(1);
  await s.pg.query('update identity.users set disabled_at = now() where id = $1', [s.owner]);

  await s.reports.resolve(
    s.listingId,
    { decision: 'take_down', reviewerFeedback: REASON },
    s.admin,
  );

  assert.equal(await s.status(), 'rejected');
  assert.equal(await s.notices(), 1);
});
