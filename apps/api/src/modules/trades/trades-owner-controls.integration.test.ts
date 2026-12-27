import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { zUpdateProviderRequest } from '@buybuild/contracts/schemas';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { AdminRepository } from '../admin/admin.repository.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ProviderReportsRepository } from './provider-reports.repository.js';
import { TradesRepository } from './trades.repository.js';
import { TradesService } from './trades.service.js';
import { ServicesRepository } from './work/services.repository.js';
import { ServicesService } from './work/services.service.js';

/** S1: an owner edits, pauses, resumes and unlists their business; the team's review can't undo the owner. */
const migrationsFolder = fileURLToPath(new URL('../../../db/migrations', import.meta.url));
const track = closeAfterEach();
const DAY = 86_400_000;
const CODE = 'SRV-OWNED';

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [owner, stranger, customer, admin] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values
        ('+919800009201'),('+919800009202'),('+919800009203'),('+919800009204') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string, string];
  const providerId = (
    await pg.query<{ id: string }>(
      `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,published_at)
       values ($1,$2,'Local repairs','plumbers','Hubballi','Vidyanagar','published',now()) returning id`,
      [CODE, owner],
    )
  ).rows[0]!.id;

  const notifier = new NotificationsService(new NotificationsRepository());
  const forgotten: string[] = [];
  const trades = new TradesService(new TradesRepository(db as never), notifier, async (code) => {
    forgotten.push(code);
  });
  const services = new ServicesService(new ServicesRepository(db as never), notifier);
  const reports = new ProviderReportsRepository(db as never);

  const row = async () =>
    (
      await pg.query<{
        status: string;
        business_name: string;
        also_categories: string[];
        is_verified: boolean;
        updated_at: Date;
        reviewed_at: Date | null;
      }>(`select * from trades.providers where id = $1`, [providerId])
    ).rows[0]!;
  const setStatus = (status: string) =>
    pg.query(`update trades.providers set status = $2 where id = $1`, [providerId, status]);
  /**
   * PGlite's clock has millisecond resolution, so an edit right after a
   * review can tie with it. Backdate the review, as if it was a while ago.
   */
  const reviewedEarlier = () =>
    pg.query(
      `update trades.providers set reviewed_at = reviewed_at - interval '1 minute' where id = $1`,
      [providerId],
    );
  const review = (status: 'published' | 'paused') =>
    services.reviewProvider(admin, providerId, { status, isVerified: false, reason: 'Checked' });
  const searchCodes = async () =>
    (await trades.search({ city: 'Hubballi' })).items.map((p) => p.listingCode);

  return {
    reviewedEarlier,
    pg,
    db,
    owner,
    stranger,
    customer,
    admin,
    providerId,
    trades,
    forgotten,
    services,
    reports,
    row,
    setStatus,
    review,
    searchCodes,
  };
}

test('an edit with a phone number in it is refused', async () => {
  const { owner, trades, row } = await setup();
  await assert.rejects(trades.update(owner, CODE, { about: 'Call 9876543210 any time' }), {
    code: 'CONTACT_DETAILS_IN_LISTING',
  });
  assert.equal((await row()).business_name, 'Local repairs');
});

test('another owner’s business, or an unlisted one, gives 404 on edit', async () => {
  const { owner, stranger, trades, setStatus } = await setup();
  await assert.rejects(trades.update(stranger, CODE, { businessName: 'Taken over' }), {
    code: 'PROVIDER_NOT_FOUND',
  });
  await setStatus('archived');
  await assert.rejects(trades.update(owner, CODE, { businessName: 'Back again' }), {
    code: 'PROVIDER_NOT_FOUND',
  });
});

test('an edit keeps the business live, stamps it, and shows as edited since review', async () => {
  const { owner, trades, services, row, review, reviewedEarlier, searchCodes } = await setup();
  await review('published');
  await reviewedEarlier();
  const before = await row();

  const edited = await trades.update(owner, CODE, { businessName: 'Vidyanagar Plumbing' });

  assert.equal(edited.businessName, 'Vidyanagar Plumbing');
  assert.equal(edited.status, 'published');
  const after = await row();
  assert.equal(after.status, 'published');
  assert.ok(after.updated_at > before.updated_at);
  assert.equal(after.reviewed_at?.getTime(), before.reviewed_at?.getTime());
  assert.deepEqual(await searchCodes(), [CODE]);
  const listed = (await services.providerReviewList()).find((p) => p.listingCode === CODE);
  assert.equal(listed?.editedSinceReview, true);
});

test('a business the team paused stays paused after an edit', async () => {
  const { owner, trades, row, review } = await setup();
  await review('paused');
  await trades.update(owner, CODE, { about: 'Licensed plumbers since 2010' });
  assert.equal((await row()).status, 'paused');
});

test('other services must be active; repeats and the main trade are dropped', async () => {
  const { pg, owner, trades, row } = await setup();
  await pg.query(`update trades.service_categories set is_active = false where slug = 'gardening'`);
  await assert.rejects(trades.update(owner, CODE, { alsoCategories: ['gardening'] }), {
    code: 'INVALID_CATEGORY',
  });

  await trades.update(owner, CODE, {
    alsoCategories: ['electricians', 'plumbers', 'electricians'],
  });
  assert.deepEqual((await row()).also_categories, ['electricians']);
});

test('fields outside the edit, like verification or the trade, change nothing', async () => {
  const { owner, trades, row } = await setup();
  const before = await row();
  const body = zUpdateProviderRequest.parse({
    isVerified: true,
    category: 'electricians',
    ratingSum: 50,
  });
  await assert.rejects(trades.update(owner, CODE, body), { code: 'INVALID_REQUEST_BODY' });
  assert.deepEqual(await row(), before);
});

test('pausing hides the business from search, and pausing twice gives 409', async () => {
  const { owner, trades, row, searchCodes } = await setup();
  const paused = await trades.changeStatus(owner, CODE, 'pause');
  assert.equal(paused.status, 'unavailable');
  assert.deepEqual(await searchCodes(), []);
  await assert.rejects(trades.changeStatus(owner, CODE, 'pause'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });

  await trades.changeStatus(owner, CODE, 'resume');
  assert.equal((await row()).status, 'published');
  assert.deepEqual(await searchCodes(), [CODE]);
});

test('status changes on another owner’s business give 404', async () => {
  const { stranger, trades, row } = await setup();
  await assert.rejects(trades.changeStatus(stranger, CODE, 'pause'), {
    code: 'PROVIDER_NOT_FOUND',
  });
  await assert.rejects(trades.changeStatus(stranger, CODE, 'unlist'), {
    code: 'PROVIDER_NOT_FOUND',
  });
  assert.equal((await row()).status, 'published');
});

test('a team-paused business can’t be resumed, but can be sent for review', async () => {
  const { owner, trades, row, review } = await setup();
  await review('paused');
  await assert.rejects(trades.changeStatus(owner, CODE, 'resume'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });

  await trades.changeStatus(owner, CODE, 'request_review');
  assert.equal((await row()).status, 'pending_review');
});

test('asking for review from live or owner-paused gives 409', async () => {
  const { owner, trades } = await setup();
  await assert.rejects(trades.changeStatus(owner, CODE, 'request_review'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
  await trades.changeStatus(owner, CODE, 'pause');
  await assert.rejects(trades.changeStatus(owner, CODE, 'request_review'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
});

test('the team can pause an owner-paused business, and the owner then can’t resume it', async () => {
  const { owner, trades, row, review } = await setup();
  await trades.changeStatus(owner, CODE, 'pause');
  await review('paused');
  assert.equal((await row()).status, 'paused');
  await assert.rejects(trades.changeStatus(owner, CODE, 'resume'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
});

test('a team publish can’t undo an owner pause or an unlist', async () => {
  const { owner, trades, row, review } = await setup();
  await trades.changeStatus(owner, CODE, 'pause');
  const paused = await row();
  await assert.rejects(review('published'), { code: 'PROVIDER_STATE_CONFLICT' });
  assert.deepEqual(await row(), paused);

  await trades.changeStatus(owner, CODE, 'unlist');
  await assert.rejects(review('published'), { code: 'PROVIDER_STATE_CONFLICT' });
  await assert.rejects(review('paused'), { code: 'PROVIDER_STATE_CONFLICT' });
  assert.equal((await row()).status, 'archived');
});

test('reviewing a business that doesn’t exist gives 404', async () => {
  const { admin, services } = await setup();
  await assert.rejects(
    services.reviewProvider(admin, crypto.randomUUID(), {
      status: 'published',
      isVerified: false,
      reason: 'x',
    }),
    { code: 'SERVICE_NOT_FOUND' },
  );
});

test('an Abuse Queue take-down leaves an unlisted business unlisted', async () => {
  const { pg, owner, customer, admin, providerId, trades, reports, row } = await setup();
  await pg.query(
    `insert into trades.provider_reports(provider_id, reporter_user_id, reason) values ($1,$2,'not_genuine')`,
    [providerId, customer],
  );
  await trades.changeStatus(owner, CODE, 'unlist');

  await reports.resolve({
    subjectId: providerId,
    resolution: 'actioned',
    takeDownReason: 'Fake',
    resolvedBy: admin,
  });
  assert.equal((await row()).status, 'archived');
});

test('unlisting closes quotes and jobs, frees the slot, and tells the customer once', async () => {
  const { pg, owner, customer, providerId, trades, services, row } = await setup();
  const request = await services.request(customer, {
    serviceId: 'plumbers',
    providerCodes: [CODE],
    brief: 'Fix a leaking kitchen tap',
    pincode: '580021',
    address: 'House 12, Vidyanagar',
  });
  const quote = await services.quote(owner, request.id, {
    providerId,
    pricePaise: 50_000,
    scope: 'Repair tap',
    exclusions: 'New tap',
    materials: 'Customer supplies',
    expiresAt: new Date(Date.now() + DAY).toISOString(),
  });
  const offering = await services.offering(owner, {
    providerId,
    serviceId: 'plumbers',
    title: 'Tap inspection',
    pricePaise: 15_000,
    unit: 'visit',
    inclusions: 'Inspect and diagnose the tap',
    pincodes: ['580021'],
  });
  const slot = await services.slot(owner, offering.id, {
    startsAt: new Date(Date.now() + 2 * DAY).toISOString(),
    endsAt: new Date(Date.now() + 2 * DAY + 3_600_000).toISOString(),
    capacity: 1,
  });
  const job = await services.book(customer, {
    offeringId: offering.id,
    slotId: slot.id,
    quantity: 1,
    pincode: '580021',
    address: 'House 12, Vidyanagar',
    idempotencyKey: crypto.randomUUID(),
  });

  const unlisted = await trades.changeStatus(owner, CODE, 'unlist');

  assert.equal(unlisted.status, 'archived');
  assert.equal((await row()).status, 'archived');
  const status = async (table: string, id: string) =>
    (await pg.query<{ status: string }>(`select status from trades.${table} where id = $1`, [id]))
      .rows[0]!.status;
  assert.equal(await status('service_quotes', quote.id), 'withdrawn');
  assert.equal(await status('service_jobs', job.id), 'cancelled');
  assert.equal(await status('service_requests', request.id), 'open');
  const { rows: slots } = await pg.query<{ reserved: number }>(
    `select reserved from trades.service_slots where id = $1`,
    [slot.id],
  );
  assert.equal(slots[0]!.reserved, 0);
  const { rows: notices } = await pg.query<{ user_id: string }>(
    `select user_id from notifications.notifications where dedupe_key like 'provider-unlisted:%'`,
  );
  assert.deepEqual(
    notices.map((n) => n.user_id),
    [customer],
  );
  await assert.rejects(trades.changeStatus(owner, CODE, 'unlist'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
});

test('after unlisting, the owner can list again in that trade', async () => {
  const { pg, owner, trades } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')`,
  );
  await trades.changeStatus(owner, CODE, 'unlist');
  const again = await trades.list(
    {
      businessName: 'Local repairs again',
      category: 'plumbers',
      city: 'Hubballi',
      pincode: '580031',
      locality: 'Vidyanagar',
    },
    owner,
  );
  assert.notEqual(again.listingCode, CODE);
});

test('the review list puts waiting businesses first, then edited ones, and leaves out unlisted', async () => {
  const { pg, owner, providerId, trades, services, review, reviewedEarlier } = await setup();
  const add = async (code: string, status: string, ageDays: number) =>
    (
      await pg.query<{ id: string }>(
        `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,created_at)
         values ($1,$2,'Another','electricians','Hubballi','Gokul',$3, now() - make_interval(days => $4)) returning id`,
        [code, owner, status, ageDays],
      )
    ).rows[0]!.id;
  await add('SRV-WAITING', 'pending_review', 30);
  await add('SRV-NEWEST', 'published', 0);
  await add('SRV-GONE', 'archived', 0);
  await pg.query(
    `update trades.providers set created_at = now() - interval '20 days' where id = $1`,
    [providerId],
  );
  await review('published');
  await reviewedEarlier();
  await trades.update(owner, CODE, { about: 'Now with drain cleaning' });

  const codes = (await services.providerReviewList()).map((p) => p.listingCode);
  assert.deepEqual(codes, ['SRV-WAITING', CODE, 'SRV-NEWEST']);
});

test('evidence nobody has decided on is flagged, listed after re-check requests, and counted for staff', async () => {
  const { pg, db, owner, services, review } = await setup();
  const add = async (
    code: string,
    status: string,
    isReviewed: boolean,
    checks: Record<string, string> = {},
  ) => {
    const id = (
      await pg.query<{ id: string }>(
        `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,created_at,reviewed_at)
         values ($1,$2,'Another','electricians','Hubballi','Gokul',$3, now() - interval '30 days', case when $4 then now() end)
         returning id`,
        [code, owner, status, isReviewed],
      )
    ).rows[0]!.id;
    for (const [kind, decision] of Object.entries(checks))
      await pg.query(
        `insert into trades.provider_verification_checks(provider_id,kind,reference,storage_key,file_name,status,reviewer_note)
         values ($1,$2,'REF-1','services/x','x.pdf',$3,'The scan is unreadable')`,
        [id, kind, decision],
      );
  };
  const toCheck = async () =>
    (await new AdminRepository(db as never).getOverview()).providersToCheckCount;
  await review('published');
  await add('SRV-DECIDED', 'published', true, { gstin: 'approved', trade_licence: 'rejected' });
  await add('SRV-PAUSED', 'paused', true);
  assert.equal(await toCheck(), 0);

  await add('SRV-EVIDENCE', 'published', true, { gstin: 'pending', trade_licence: 'pending' });
  await add('SRV-WAITING', 'pending_review', false, { gstin: 'pending' });
  await add('SRV-NEVER-REVIEWED', 'published', false);
  await add('SRV-GONE', 'archived', false, { gstin: 'pending' });

  // Waiting for two reasons at once is still one business; an unlisted one is not waiting.
  assert.equal(await toCheck(), 3);
  const list = await services.providerReviewList();
  assert.deepEqual(
    list.slice(0, 2).map((p) => [p.listingCode, p.pendingCheckCount]),
    [
      ['SRV-WAITING', 1],
      ['SRV-EVIDENCE', 2],
    ],
  );
  assert.equal(list.length, 6, 'every business but the unlisted one');
  assert.ok(list.slice(2).every((p) => p.pendingCheckCount === 0));
});

test('a business our team paused, or one waiting for review, can’t be unlisted to dodge that review', async () => {
  const { owner, trades, row, review } = await setup();
  await review('paused');
  await assert.rejects(trades.changeStatus(owner, CODE, 'unlist'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
  await trades.changeStatus(owner, CODE, 'request_review');
  await assert.rejects(trades.changeStatus(owner, CODE, 'unlist'), {
    code: 'PROVIDER_STATE_CONFLICT',
  });
  assert.equal((await row()).status, 'pending_review');
});

test('a review, a pause or a resume is not an edit', async () => {
  const { owner, trades, services, review, reviewedEarlier } = await setup();
  const edited = async () =>
    (await services.providerReviewList()).find((p) => p.listingCode === CODE)?.editedSinceReview;

  await review('published');
  assert.equal(await edited(), false);
  await trades.changeStatus(owner, CODE, 'pause');
  await trades.changeStatus(owner, CODE, 'resume');
  assert.equal(await edited(), false);

  await reviewedEarlier();
  await trades.update(owner, CODE, { about: 'Now with drain cleaning' });
  assert.equal(await edited(), true);
  await review('published');
  assert.equal(await edited(), false);
});

test('a pincode India Post doesn’t know is refused as a bad request, not a 500', async () => {
  const { pg, owner, trades } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')`,
  );

  await assert.rejects(trades.update(owner, CODE, { pincode: '999999' }), {
    code: 'UNKNOWN_PINCODE',
    statusCode: 400,
  });
  await assert.rejects(
    trades.list(
      {
        businessName: 'Dharwad Electricals',
        category: 'electricians',
        city: 'Dharwad',
        pincode: '999999',
      },
      owner,
    ),
    { code: 'UNKNOWN_PINCODE', statusCode: 400 },
  );

  const saved = await trades.update(owner, CODE, { pincode: '580031' });
  assert.equal(saved.pincode, '580031');
});

test('an edit, pause, resume and unlist each drop the cached public page; a refused edit does not', async () => {
  const { owner, trades, forgotten } = await setup();
  await assert.rejects(trades.update(owner, CODE, { about: 'Call 9876543210 any time' }));
  assert.deepEqual(forgotten, []);

  await trades.update(owner, CODE, { about: 'Licensed plumbers since 2010' });
  await trades.changeStatus(owner, CODE, 'pause');
  await trades.changeStatus(owner, CODE, 'resume');
  await trades.changeStatus(owner, CODE, 'unlist');
  assert.deepEqual(forgotten, [CODE, CODE, CODE, CODE]);
});
