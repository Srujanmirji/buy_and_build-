import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { eraseEstateAccount } from '../account-erasure.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * The property onboarding spec, part 1d: a listing is saved as a server draft
 * from the first step and published at the end; owners go live at once, and
 * agents' and builders' listings wait for an admin.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  let phone = 9800000600;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [`+91${(phone += 1)}`]))
      .rows[0]!.id;
  const owner = await user();
  const agent = await user();
  const admin = await user();
  const awards: string[] = [];
  const estate = new EstateService(new EstateRepository(db as never), undefined, undefined, {
    async awardForApprovedListing(listingId) {
      awards.push(listingId);
      return { paid: false as const, reason: 'no_referral_code' as const };
    },
  });
  const status = async (id: string) =>
    (await pg.query<{ status: string; published_at: Date | null }>(
      `select status, published_at from estate.listings where id = $1`,
      [id],
    )).rows[0];
  return { db, pg, owner, agent, admin, estate, status, awards };
}

const COMPLETE = {
  title: 'Two bedroom flat near the park',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 2,
  monthlyRentPaise: 18_000_00,
};

const hidden = async (estate: EstateService, listingCode: string) => {
  await assert.rejects(estate.findPublic(listingCode), { code: 'LISTING_NOT_FOUND' });
  const { items } = await estate.search({ city: 'Hubballi' } as never);
  assert.ok(!items.some((item) => item.listingCode === listingCode), 'not in search');
};

test('a draft starts from the first step and nobody else can see it', async () => {
  const { owner, estate, status } = await setup();

  const draft = await estate.startDraft(
    { purpose: 'rent', propertyType: 'apartment', relationship: 'owner', city: 'Hubballi' } as never,
    owner,
  );

  assert.equal(draft.status, 'draft');
  assert.equal((await status(draft.id))!.published_at, null);
  await hidden(estate, draft.listingCode);
  const mine = await estate.listMine(owner);
  assert.deepEqual(mine.map((listing) => listing.status), ['draft']);
});

test('a draft saves step by step without a price, and checks what it is given', async () => {
  const { owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'pg', relationship: 'owner' } as never, owner);

  await estate.update(draft.id, owner, { localityPublic: 'Vidyanagar', state: 'Karnataka' } as never);
  await estate.update(draft.id, owner, { pgTotalBeds: 20 } as never);
  await assert.rejects(estate.update(draft.id, owner, { seatsMin: 4 } as never), { code: 'COMMERCIAL_DETAILS_ONLY' });
});

test('publishing an unfinished draft says what is missing', async () => {
  const { owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);

  await assert.rejects(estate.publish(draft.id, owner), { code: 'DRAFT_INCOMPLETE' });
  await estate.update(draft.id, owner, { ...COMPLETE, monthlyRentPaise: undefined } as never);
  await assert.rejects(estate.publish(draft.id, owner), { code: 'RENT_REQUIRED' });

  const pg = await estate.startDraft({ purpose: 'rent', propertyType: 'pg', relationship: 'owner' } as never, owner);
  await estate.update(pg.id, owner, { ...COMPLETE, monthlyRentPaise: undefined, bedrooms: undefined, pgFor: 'anyone' } as never);
  await assert.rejects(estate.publish(pg.id, owner), { code: 'PG_ROOMS_REQUIRED' });
});

test('an owner\'s draft goes live when published, and only once', async () => {
  const { owner, estate, status } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, COMPLETE as never);

  const published = await estate.publish(draft.id, owner);

  assert.equal(published.status, 'published');
  assert.ok((await status(draft.id))!.published_at instanceof Date);
  assert.equal((await estate.findPublic(draft.listingCode)).title, COMPLETE.title);
  const publishedAt = (await status(draft.id))!.published_at;

  // The first answer was lost on a weak connection: asking again is the same answer.
  assert.deepEqual(await estate.publish(draft.id, owner), published);
  assert.deepEqual((await status(draft.id))!.published_at, publishedAt, 'it did not go live again');
});

test('publishing again answers with the listing, waiting or live, and only its owner', async () => {
  const { owner, agent, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'developer_rep' } as never, agent);
  await estate.update(draft.id, agent, COMPLETE as never);
  await estate.publish(draft.id, agent);

  assert.equal((await estate.publish(draft.id, agent)).status, 'pending_review');
  await assert.rejects(estate.publish(draft.id, owner), { code: 'LISTING_NOT_FOUND' });
});

test('two publishes at once both succeed', async () => {
  const { owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, COMPLETE as never);

  const [first, second] = await Promise.all([estate.publish(draft.id, owner), estate.publish(draft.id, owner)]);

  assert.equal(first.status, 'published');
  assert.deepEqual(second, first);
});

test('a listing that has moved on from being published is not published again', async () => {
  const { owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, COMPLETE as never);
  await estate.publish(draft.id, owner);
  await estate.setPaused(draft.id, owner, { isPaused: true });

  await assert.rejects(estate.publish(draft.id, owner), { code: 'LISTING_STATE' });
});

test('a PG draft is published at its cheapest bed', async () => {
  const { owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'pg', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, {
    ...COMPLETE,
    monthlyRentPaise: undefined,
    bedrooms: undefined,
    pgFor: 'anyone',
    pgRoomOptions: [{ sharing: 2, rentPaise: 9_000_00 }, { sharing: 1, rentPaise: 14_000_00 }],
  } as never);

  await estate.publish(draft.id, owner);

  assert.equal((await estate.findPublic(draft.listingCode)).monthlyRentPaise, 9_000_00);
});

test('an agent\'s listing waits for an admin, whether posted at once or from a draft', async () => {
  const { agent, admin, estate, status } = await setup();
  const posted = await estate.submit(
    { ...COMPLETE, purpose: 'rent', propertyType: 'apartment', relationship: 'authorized_agent' } as never,
    agent,
  );
  const draft = await estate.startDraft(
    { purpose: 'rent', propertyType: 'apartment', relationship: 'developer_rep' } as never,
    agent,
  );
  await estate.update(draft.id, agent, COMPLETE as never);
  const fromDraft = await estate.publish(draft.id, agent);

  for (const listing of [posted, fromDraft]) {
    assert.equal(listing.status, 'pending_review');
    assert.equal((await status(listing.id))!.published_at, null);
    await hidden(estate, listing.listingCode);
  }
  const queue = await estate.moderationQueue();
  assert.deepEqual(
    queue.map((item) => item.listingCode).sort(),
    [posted.listingCode, fromDraft.listingCode].sort(),
  );

  await estate.moderate(posted.id, { decision: 'approve' }, admin);
  assert.equal((await status(posted.id))!.status, 'published');
  assert.ok((await status(posted.id))!.published_at instanceof Date);
  assert.equal((await estate.findPublic(posted.listingCode)).title, COMPLETE.title);

  await estate.moderate(fromDraft.id, { decision: 'reject', reviewerFeedback: 'The photos are of another flat' }, admin);
  assert.equal((await status(fromDraft.id))!.status, 'rejected');
  await hidden(estate, fromDraft.listingCode);
});

test('an owner still goes live at once', async () => {
  const { owner, estate } = await setup();
  const listing = await estate.submit(
    { ...COMPLETE, purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never,
    owner,
  );

  assert.equal(listing.status, 'published');
  assert.equal((await estate.findPublic(listing.listingCode)).title, COMPLETE.title);
});

test('deleting an account removes its drafts, private details and all', async () => {
  const { db, pg, owner, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, { unitNoPrivate: 'B-404' } as never);

  await db.transaction((tx) => eraseEstateAccount(tx as never, owner, '+919800000000'));

  const { rows } = await pg.query(`select 1 from estate.listings where id = $1`, [draft.id]);
  assert.equal(rows.length, 0);
});

test('the poster reads their own draft back, private fields included; nobody else can', async () => {
  const { owner, agent, estate } = await setup();
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, { ...COMPLETE, monthlyRentPaise: undefined, unitNoPrivate: 'B-404', towerName: 'Tower B' } as never);

  const own = await estate.findOwn(draft.id, owner);

  assert.equal(own.status, 'draft');
  assert.equal(own.relationship, 'owner');
  assert.equal(own.unitNoPrivate, 'B-404');
  assert.equal(own.listing.towerName, 'Tower B');
  assert.equal(own.listing.title, COMPLETE.title);
  await assert.rejects(estate.findOwn(draft.id, agent), { code: 'LISTING_NOT_FOUND' });
});

test('a rent or price above the limit is refused on posting and editing; a stored one still reads', async () => {
  const { owner, estate, pg } = await setup();
  const flat = { ...COMPLETE, purpose: 'rent', propertyType: 'apartment', relationship: 'owner' };
  const rentTooHigh = { code: 'RENT_TOO_HIGH', statusCode: 400, message: 'Enter a monthly rent of up to ₹1 crore.' };

  await assert.rejects(estate.submit({ ...flat, monthlyRentPaise: 1_000_000_001 } as never, owner), rentTooHigh);
  await assert.rejects(
    estate.submit({ ...flat, purpose: 'sale', monthlyRentPaise: undefined, salePricePaise: 1_000_000_000_001 } as never, owner),
    { code: 'SALE_PRICE_TOO_HIGH', statusCode: 400 },
  );
  await assert.rejects(
    estate.submit({ ...flat, propertyType: 'pg', bedrooms: undefined, pgFor: 'anyone', pgRoomOptions: [{ sharing: 2, rentPaise: 1_000_000_001 }] } as never, owner),
    rentTooHigh,
  );

  const live = await estate.submit({ ...flat, monthlyRentPaise: 1_000_000_000 } as never, owner);
  await assert.rejects(estate.update(live.id, owner, { monthlyRentPaise: 1_000_000_001 } as never), rentTooHigh);

  // Stored before the limit: it still reads, and other words can still be corrected.
  await pg.query(`update estate.listings set monthly_rent_paise = 99999999999900 where id = $1`, [live.id]);
  assert.equal((await estate.findPublic(live.listingCode)).monthlyRentPaise, 99999999999900);
  assert.equal((await estate.update(live.id, owner, { title: 'Two bedroom flat by the park' } as never)).monthlyRentPaise, 99999999999900);

  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, COMPLETE as never);
  await pg.query(`update estate.listings set monthly_rent_paise = 1000000001 where id = $1`, [draft.id]);
  await assert.rejects(estate.publish(draft.id, owner), rentTooHigh);
});
