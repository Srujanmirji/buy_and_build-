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
import { ListingReportsRepository } from '../reports/listing-reports.repository.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * A live listing nobody confirms is reminded on day 53 and expires on day 60,
 * and only after a reminder at least 7 days old. Every move back to live
 * starts a new 60 days.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');
const DAY = 24 * 60 * 60 * 1000;

const track = closeAfterEach();

/** Runs `between` after the job reads what is due and before it writes. */
class RacingRepository extends EstateRepository {
  between: (() => Promise<void>) | undefined;
  /** Runs after renew reads the owner's listing and before it writes. */
  afterOwnedRead: (() => Promise<void>) | undefined;

  /** Listing ids whose expiry step throws, as a broken notice would. */
  failing = new Set<string>();

  override async takeExpiryStep(...args: Parameters<EstateRepository['takeExpiryStep']>) {
    if (this.failing.has(args[0])) throw new Error('notice failed');
    return super.takeExpiryStep(...args);
  }

  override async findOwned(...args: Parameters<EstateRepository['findOwned']>) {
    const row = await super.findOwned(...args);
    const after = this.afterOwnedRead;
    this.afterOwnedRead = undefined;
    await after?.();
    return row;
  }

  override async dueForExpiry(...args: Parameters<EstateRepository['dueForExpiry']>) {
    const rows = await super.dueForExpiry(...args);
    const between = this.between;
    this.between = undefined;
    await between?.();
    return rows;
  }
}

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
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
  const stranger = await user();

  const repository = new RacingRepository(db as never);
  const notifications = new NotificationsService(new NotificationsRepository());
  const referrals = {
    awardForApprovedListing: async () => ({
      paid: false as const,
      reason: 'no_referral_code' as const,
    }),
  };
  const estate = new EstateService(repository, undefined, notifications, referrals);
  const second = new EstateService(new EstateRepository(db as never), undefined, notifications);

  const post = async (title = '2 BHK in Vidyanagar') => {
    const listing = await estate.submit(
      {
        title,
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
      owner,
    );
    await pg.query(`update estate.listings set status = 'published' where id = $1`, [listing.id]);
    return listing.id;
  };

  /** Put a listing where the clock would have it: confirmed and reminded so many days ago. */
  const age = async (
    id: string,
    confirmedDaysAgo: number,
    remindedDaysAgo: number | null = null,
  ) => {
    await pg.query(
      `update estate.listings
         set confirmed_at = now() - make_interval(days => $2),
             expiry_reminded_at = case when $3::int is null then null else now() - make_interval(days => $3::int) end
       where id = $1`,
      [id, confirmedDaysAgo, remindedDaysAgo],
    );
  };

  const row = async (id: string) =>
    (
      await pg.query<{ status: string; confirmed_at: Date; expiry_reminded_at: Date | null }>(
        'select status, confirmed_at, expiry_reminded_at from estate.listings where id = $1',
        [id],
      )
    ).rows[0]!;

  const notices = async (kind: 'listing_expiring' | 'listing_expired') =>
    (
      await pg.query<{ title: string; link: string }>(
        `select title, link from notifications.notifications where user_id = $1 and kind = $2`,
        [owner, kind],
      )
    ).rows;

  const searchIds = async () => {
    return (await estate.search({ city: 'Hubballi' })).items.map((item) => item.id);
  };

  return {
    pg,
    db,
    owner,
    stranger,
    repository,
    estate,
    second,
    post,
    age,
    row,
    notices,
    searchIds,
  };
}

test('day 53 reminds once; day 60, with a 7-day-old reminder, expires and leaves search', async () => {
  const { estate, post, age, row, notices, searchIds } = await setup();
  const id = await post('Is this still for sale');

  await age(id, 52);
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 0, failures: [] });

  await age(id, 53);
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 1, expired: 0, failures: [] });
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 0, failures: [] });
  const [reminder] = await notices('listing_expiring');
  assert.equal(reminder?.title, 'Is Is this still for sale still available?');
  assert.equal(reminder?.link, '/sell/listed');

  await age(id, 60, 7);
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 1, failures: [] });
  assert.equal((await row(id)).status, 'expired');
  assert.equal((await notices('listing_expired')).length, 1);
  assert.equal((await notices('listing_expired'))[0]?.title, 'Your listing has expired');
  assert.ok(!(await searchIds()).includes(id));
});

test('no expiry without a reminder from this period, or with one under 7 days old', async () => {
  const { estate, post, age, row } = await setup();
  const early = await post();
  // Day 59 with an 8-day-old reminder: a day short of expiry.
  await age(early, 59, 8);
  const unreminded = await post();
  const recent = await post();
  const lastPeriod = await post();

  // The job was down: 70 days, never reminded. It is reminded now, not expired.
  await age(unreminded, 70);
  await age(recent, 70, 6);
  // A reminder from before the clock last restarted doesn't count.
  await age(lastPeriod, 70, 75);

  const result = await estate.expireStaleListings();
  assert.deepEqual(result, { reminded: 2, expired: 0, failures: [] });
  for (const id of [unreminded, recent, lastPeriod])
    assert.equal((await row(id)).status, 'published');
});

test('a renewed listing is reminded again next period: the old notice does not block it', async () => {
  const { estate, owner, post, age, notices } = await setup();
  const id = await post();

  await age(id, 53);
  await estate.expireStaleListings();
  await estate.renew(id, owner);

  await age(id, 53);
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 1, expired: 0, failures: [] });
  assert.equal((await notices('listing_expiring')).length, 2);
});

test('two replicas running at once send one reminder and one expiry notice', async () => {
  const { estate, second, post, age, notices } = await setup();
  const reminded = await post();
  const expiring = await post();
  await age(reminded, 54);
  await age(expiring, 61, 8);

  const [a, b] = await Promise.all([estate.expireStaleListings(), second.expireStaleListings()]);

  assert.equal(a.reminded + b.reminded, 1);
  assert.equal(a.expired + b.expired, 1);
  assert.equal((await notices('listing_expiring')).length, 1);
  assert.equal((await notices('listing_expired')).length, 1);
});

test('an owner who renews between the job reading and writing keeps the listing live, with no notice', async () => {
  const { estate, owner, repository, post, age, row, notices } = await setup();
  const id = await post();
  await age(id, 61, 8);

  repository.between = async () => {
    await estate.renew(id, owner);
  };
  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 0, failures: [] });

  assert.equal((await row(id)).status, 'published');
  assert.deepEqual(await notices('listing_expired'), []);
});

test('the job works through more than one batch', async () => {
  const { estate, post, age } = await setup();
  const ids = [];
  for (let n = 0; n < 5; n += 1) ids.push(await post(`Listing ${n}`));
  for (const id of ids) await age(id, 53);

  assert.deepEqual(await estate.expireStaleListings(new Date(), 2), {
    reminded: 5,
    expired: 0,
    failures: [],
  });
});

test('paused, sold and hidden listings past day 60 are neither reminded nor expired', async () => {
  const { pg, estate, post, age, notices } = await setup();
  for (const status of ['paused', 'unavailable', 'under_review']) {
    const id = await post();
    await age(id, 90, 20);
    await pg.query(`update estate.listings set status = $2 where id = $1`, [id, status]);
  }

  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 0, failures: [] });
  assert.deepEqual(await notices('listing_expiring'), []);
});

test('Keep it live resets the clock; Renew brings an expired listing back', async () => {
  const { estate, owner, post, age, row } = await setup();
  const live = await post();
  await age(live, 55, 2);

  const kept = await estate.renew(live, owner);
  assert.equal(kept.status, 'published');
  assert.equal((await row(live)).expiry_reminded_at, null);
  const left = Date.parse(kept.expiresAt!) - Date.now();
  assert.ok(left > 59 * DAY && left <= 60 * DAY, `expiresAt ${kept.expiresAt}`);

  const gone = await post();
  await age(gone, 61, 8);
  await estate.expireStaleListings();
  const renewed = await estate.renew(gone, owner);
  assert.equal(renewed.status, 'published');
  assert.equal((await row(gone)).status, 'published');
});

test('renew refuses paused, sold, taken-down and other people’s listings', async () => {
  const { pg, estate, owner, stranger, post } = await setup();
  const at = async (status: string) => {
    const id = await post();
    await pg.query(`update estate.listings set status = $2 where id = $1`, [id, status]);
    return id;
  };

  await assert.rejects(estate.renew(await at('paused'), owner), { code: 'LISTING_STATE' });
  await assert.rejects(estate.renew(await at('unavailable'), owner), { code: 'LISTING_STATE' });
  await assert.rejects(estate.renew(await at('under_review'), owner), { code: 'LISTING_STATE' });
  await assert.rejects(estate.renew(await at('rejected'), owner), { code: 'LISTING_CLOSED' });
  await assert.rejects(estate.renew(await post(), stranger), { code: 'LISTING_NOT_FOUND' });
});

test('resume, back on the market, publishing and approval each start a new 60 days', async () => {
  const { pg, estate, owner, post, age, row } = await setup();
  const fresh = (id: string) =>
    row(id).then((r) => {
      assert.ok(
        Date.now() - r.confirmed_at.getTime() < DAY,
        `confirmed_at ${r.confirmed_at.toISOString()}`,
      );
      assert.equal(r.expiry_reminded_at, null);
    });

  const paused = await post();
  await estate.setPaused(paused, owner, { isPaused: true });
  await age(paused, 80, 20);
  await estate.setPaused(paused, owner, { isPaused: false });
  await fresh(paused);

  const sold = await post();
  await estate.setAvailability(sold, owner, { isAvailable: false });
  await age(sold, 80, 20);
  await estate.setAvailability(sold, owner, { isAvailable: true });
  await fresh(sold);

  // Waiting for review for weeks, then approved: not reminded the next day.
  const reviewed = await post();
  await pg.query(`update estate.listings set status = 'pending_review' where id = $1`, [reviewed]);
  await age(reviewed, 80);
  const admin = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000799') returning id`,
    )
  ).rows[0]!.id;
  await estate.moderate(reviewed, { decision: 'approve' }, admin);
  await fresh(reviewed);
});

test('a listing hidden by reports for months, then restored, gets a full new period', async () => {
  const { pg, db, estate, stranger, post, age, row } = await setup();
  const id = await post();
  await pg.query(`update estate.listings set status = 'under_review' where id = $1`, [id]);
  await pg.query(
    `insert into estate.listing_reports (listing_id, reporter_user_id, reason) values ($1, $2, 'sold_or_rented')`,
    [id, stranger],
  );
  await age(id, 90, 30);

  const reports = new ListingReportsRepository(db as never);
  const restored = await reports.resolve({
    decision: 'dismiss',
    listingId: id,
    resolvedBy: stranger,
    reviewerFeedback: null,
  });
  assert.ok(restored);
  assert.equal((await row(id)).status, 'published');

  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 0, failures: [] });
});

test('the owner sees expiresAt on a live listing only; public reads never carry it', async () => {
  const { estate, owner, post, pg } = await setup();
  const live = await post();
  const paused = await post();
  await pg.query(`update estate.listings set status = 'paused' where id = $1`, [paused]);

  const mine = await estate.listMine(owner);
  assert.equal(typeof mine.find((l) => l.id === live)?.expiresAt, 'string');
  assert.equal(mine.find((l) => l.id === paused)?.expiresAt, null);

  const code = (
    await pg.query<{ listing_code: string }>(
      'select listing_code from estate.listings where id = $1',
      [live],
    )
  ).rows[0]!.listing_code;
  const page = await estate.findPublic(code);
  assert.ok(!('expiresAt' in (page as object)));
});

test('both new notification kinds pass the kind check', async () => {
  const { pg, owner } = await setup();
  for (const kind of ['listing_expiring', 'listing_expired']) {
    await pg.query(
      `insert into notifications.notifications (user_id, kind, title, body, link, dedupe_key)
       values ($1, $2, 't', 'b', '/sell/listed', $2)`,
      [owner, kind],
    );
  }
});

test('a 200-character title still fits both notices', async () => {
  const { estate, post, age, notices } = await setup();
  const id = await post('A'.repeat(200));
  await age(id, 53);
  await estate.expireStaleListings();
  await age(id, 60, 7);

  assert.deepEqual(await estate.expireStaleListings(), { reminded: 0, expired: 1, failures: [] });
  assert.equal((await notices('listing_expiring')).length, 1);
  assert.equal((await notices('listing_expired')).length, 1);
});

test('Keep it live tapped while the job expires the listing still puts it back live', async () => {
  const { estate, second, owner, repository, post, age, row } = await setup();
  const id = await post();
  await age(id, 61, 8);

  repository.afterOwnedRead = async () => {
    assert.equal((await second.expireStaleListings()).expired, 1);
  };
  const renewed = await estate.renew(id, owner);

  assert.equal(renewed.status, 'published');
  assert.equal((await row(id)).status, 'published');
});

test('past day 53 with no reminder yet, expiresAt is at least a week away, not in the past', async () => {
  const { estate, owner, post, age } = await setup();
  const id = await post();
  await age(id, 61);

  const listing = (await estate.listMine(owner)).find((l) => l.id === id)!;
  const left = Date.parse(listing.expiresAt!) - Date.now();
  assert.ok(left > 7 * DAY - 60_000, `expiresAt ${listing.expiresAt}`);
});

test(
  'a listing that keeps failing is passed over, and the rest are still done',
  { timeout: 60_000 },
  async () => {
    const { estate, repository, post, age } = await setup();
    const ids = [await post(), await post(), await post()];
    for (const id of ids) await age(id, 53);
    const broken = [...ids].sort()[0]!;
    repository.failing.add(broken);

    const result = await estate.expireStaleListings(new Date(), 1);

    assert.equal(result.reminded, 2);
    assert.equal(result.failures.length, 1);
  },
);
