import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from '../estate/listings/listings.repository.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { TradesRepository } from '../trades/trades.repository.js';
import { TradesService } from '../trades/trades.service.js';
import { RevealsRepository } from './reveals.repository.js';
import { FREE_MONTHLY_REVEALS, RevealsService } from './reveals.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * The owner's half of a reveal — told, and shown who asked — against real
 * migrations, because "told if and only if it was recorded" is a transaction.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000070;
  const user = async (fullName: string | null = null) =>
    (await pg.query<{ id: string }>(
      `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
      [`+91${(phone += 1)}`, fullName],
    )).rows[0]!.id;

  const owner = await user('Owner');
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (title: string) =>
    estate.submit(
      {
        title,
        purpose: 'rent',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        monthlyRentPaise: 15_000_00,
      },
      owner,
    );
  const trades = new TradesService(new TradesRepository(db as never));
  const reveals = new RevealsService(
    new RevealsRepository(db as never),
    // No projects in this suite: a project directory that finds nothing.
    {
      listing: estate,
      provider: trades,
      project: { findContactSubject: async () => null, listCodesPostedBy: async () => [] },
    },
    new NotificationsService(new NotificationsRepository()),
  );
  const inbox = async () =>
    (await pg.query<{ user_id: string; kind: string; title: string; body: string }>(
      'select user_id, kind, title, body from notifications.notifications order by created_at',
    )).rows;

  return { pg, user, owner, post, trades, reveals, inbox };
}

test('a provider’s owner sees the lead too, alongside a listing’s', async () => {
  // Both directories feed one inbox: the owner's leads are matched on what
  // they post in each, through estate's and trades' services.
  const { pg, user, owner, post, trades, reveals } = await setup();
  const listing = await post('Flat');
  const provider = await trades.list(
    { businessName: 'Owner Plumbing', category: 'plumbers', locality: 'Vidyanagar', city: 'Hubballi' },
    owner,
  );
  await pg.query(`update trades.providers set status = 'published', published_at = now()`);
  const buyer = await user('Asha');

  await reveals.reveal({ userId: buyer, subjectType: 'provider', subjectCode: provider.listingCode });
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  const leads = await reveals.received(owner);
  assert.deepEqual(leads.map((lead) => lead.subjectType).sort(), ['listing', 'provider']);
  assert.ok(leads.every((lead) => lead.buyerName === 'Asha'));
});

test('a provider that is not published cannot be revealed', async () => {
  const { pg, user, owner, trades, reveals } = await setup();
  const provider = await trades.list(
    { businessName: 'Draft Plumbing', category: 'plumbers', locality: 'Vidyanagar', city: 'Hubballi' },
    owner,
  );
  await pg.query(`update trades.providers set status = 'rejected'`);
  const buyer = await user();

  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'provider', subjectCode: provider.listingCode }),
    /no longer available/i,
  );
});

test('the owner is told, and sees who asked with their number', async () => {
  const { user, owner, post, reveals, inbox } = await setup();
  const listing = await post('2 BHK near Vidyanagar');
  const buyer = await user('Ravi');

  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  const [notice] = await inbox();
  assert.equal(notice?.user_id, owner);
  assert.equal(notice?.kind, 'contact_revealed');
  assert.match(notice!.body, /2 BHK near Vidyanagar/);
  assert.doesNotMatch(`${notice!.title} ${notice!.body}`, /Ravi|98000/, 'no name or number on a lock screen');

  const [lead] = await reveals.received(owner);
  assert.equal(lead?.buyerName, 'Ravi');
  assert.equal(lead?.buyerPhone, '+919800000072');
  assert.equal(lead?.subjectCode, listing.listingCode);
});

test('asking again tells nobody twice', async () => {
  const { user, owner, post, reveals, inbox } = await setup();
  const listing = await post('Flat');
  const buyer = await user();

  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  assert.equal((await inbox()).length, 1);
  assert.equal((await reveals.received(owner)).length, 1);
});

test('a reveal refused for the allowance tells the owner nothing', async () => {
  const { user, owner, post, reveals, inbox } = await setup();
  const buyer = await user();
  const listings = [];
  for (let index = 0; index <= FREE_MONTHLY_REVEALS; index += 1) {
    listings.push(await post(`Flat ${index}`));
  }

  for (const listing of listings.slice(0, FREE_MONTHLY_REVEALS)) {
    await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  }
  await assert.rejects(
    reveals.reveal({
      userId: buyer,
      subjectType: 'listing',
      subjectCode: listings[FREE_MONTHLY_REVEALS]!.listingCode,
    }),
  );

  assert.equal((await inbox()).length, FREE_MONTHLY_REVEALS);
  assert.equal((await reveals.received(owner)).length, FREE_MONTHLY_REVEALS);
});

test('an owner opening their own listing is not a lead', async () => {
  const { owner, post, reveals, inbox } = await setup();
  const listing = await post('Mine');

  // Refused outright, so it neither spends a reveal nor makes a lead.
  await assert.rejects(
    () => reveals.reveal({ userId: owner, subjectType: 'listing', subjectCode: listing.listingCode }),
    /This is your own listing/,
  );

  assert.deepEqual(await inbox(), []);
  assert.deepEqual(await reveals.received(owner), []);
});

test('reveals from before buyers were told stay private', async () => {
  const { pg, user, owner, post, reveals } = await setup();
  const listing = await post('Older');
  const buyer = await user('Before');

  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  // As every row written before this change is: not agreed to share.
  await pg.query('update reveals.contact_reveals set shared_with_owner = false');

  assert.deepEqual(await reveals.received(owner), []);
});

test('nobody sees the leads on somebody else’s listing', async () => {
  const { user, post, reveals } = await setup();
  const listing = await post('Not yours');
  const buyer = await user();
  const stranger = await user();

  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  assert.deepEqual(await reveals.received(stranger), []);
  assert.deepEqual(await reveals.received(buyer), []);
});

test('an owner sees how many people asked on each listing, counting only other people', async () => {
  const { pg, user, owner, post, reveals } = await setup();
  const busy = await post('Busy flat');
  const quiet = await post('Quiet flat');
  for (const name of ['Asha', 'Ravi']) {
    await reveals.reveal({ userId: await user(name), subjectType: 'listing', subjectCode: busy.listingCode });
  }
  // The owner cannot reveal their own number (refused since 868ce30), so it never counts.
  await assert.rejects(
    () => reveals.reveal({ userId: owner, subjectType: 'listing', subjectCode: busy.listingCode }),
    /your own listing/,
  );
  // A reveal from before buyers were told still counts: a number names nobody.
  await pg.query(`update reveals.contact_reveals set shared_with_owner = false`);

  const counts = await reveals.receivedCounts(owner);

  assert.deepEqual(counts, [{ subjectType: 'listing', subjectCode: busy.listingCode, count: 2 }]);
  assert.ok(!counts.some((item) => item.subjectCode === quiet.listingCode));
});

test('nobody sees counts for somebody else’s listings', async () => {
  const { user, post, reveals } = await setup();
  const listing = await post('Flat');
  await reveals.reveal({ userId: await user('Asha'), subjectType: 'listing', subjectCode: listing.listingCode });

  assert.deepEqual(await reveals.receivedCounts(await user('Stranger')), []);
});

test('a lead starts as new, and its owner can mark where they are with it', async () => {
  const { user, owner, post, reveals } = await setup();
  const listing = await post('Flat');
  await reveals.reveal({ userId: await user('Asha'), subjectType: 'listing', subjectCode: listing.listingCode });

  const [lead] = await reveals.received(owner);
  assert.equal(lead?.status, 'new');

  await reveals.setLeadStatus(owner, lead!.id, { status: 'visit_planned' });

  assert.equal((await reveals.received(owner))[0]?.status, 'visit_planned');
});

test('nobody else can set the status of a lead, and the answer gives nothing away', async () => {
  const { pg, user, owner, post, reveals } = await setup();
  const listing = await post('Flat');
  const buyer = await user('Asha');
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  const [lead] = await reveals.received(owner);

  // A stranger, the buyer themselves, and a malformed id all read as "no such lead".
  for (const [who, id] of [
    [await user('Stranger'), lead!.id],
    [buyer, lead!.id],
    [owner, 'not-a-uuid'],
    [owner, '00000000-0000-4000-8000-000000000000'],
  ] as const) {
    await assert.rejects(reveals.setLeadStatus(who, id, { status: 'called' }), /not on your listings/);
  }

  // A lead the buyer never agreed to share is not the owner's to mark either.
  await pg.query('update reveals.contact_reveals set shared_with_owner = false');
  await assert.rejects(reveals.setLeadStatus(owner, lead!.id, { status: 'called' }), /not on your listings/);

  const { rows } = await pg.query<{ owner_status: string }>('select owner_status from reveals.contact_reveals');
  assert.deepEqual(rows, [{ owner_status: 'new' }]);
});

test('the owner can note something on a lead, change it, and clear it', async () => {
  const { user, owner, post, reveals } = await setup();
  const listing = await post('Flat');
  await reveals.reveal({ userId: await user('Asha'), subjectType: 'listing', subjectCode: listing.listingCode });
  const [lead] = await reveals.received(owner);
  assert.equal(lead?.note, null);

  await reveals.setLeadStatus(owner, lead!.id, { note: '  Call after 6pm  ' });
  assert.deepEqual(
    (await reveals.received(owner)).map(({ note, status }) => ({ note, status })),
    [{ note: 'Call after 6pm', status: 'new' }],
    'a note alone leaves the status as it was',
  );

  await reveals.setLeadStatus(owner, lead!.id, { status: 'called', note: '   ' });
  assert.deepEqual(
    (await reveals.received(owner)).map(({ note, status }) => ({ note, status })),
    [{ note: null, status: 'called' }],
  );
});
