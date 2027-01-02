import { startOfNextMonth } from '../../platform/time/month.js';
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
import { AgentApplicationsRepository } from '../referral/agent-applications.repository.js';
import { RevealsRepository } from './reveals.repository.js';
import { RevealsService } from './reveals.service.js';
import { leadReportsStore } from './lead-reports.js';
import { PremiumRepository } from '../premium/premium.repository.js';
import { PremiumService } from '../premium/premium.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { BlocksRepository } from '../blocks/blocks.repository.js';
import { BlocksService } from '../blocks/blocks.service.js';

/**
 * The owner's half of a reveal — told, and shown who asked — against real
 * migrations, because "told if and only if it was recorded" is a transaction.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

/** What the migration gives every account until an admin changes it. */
const FREE_MONTHLY_REVEALS = 5;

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
  const post = (title: string, details: Record<string, unknown> = {}) =>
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
        ...details,
      } as never,
      owner,
    );
  const trades = new TradesService(new TradesRepository(db as never));
  const blocks: BlocksService = new BlocksService(new BlocksRepository(db as never), {
    lead: (ref, blockerUserId) => reveals.leadBuyer(blockerUserId, ref),
    listing: (ref) => reveals.ownerOf('listing', ref),
    provider: (ref) => reveals.ownerOf('provider', ref),
    project: (ref) => reveals.ownerOf('project', ref),
    builder: async () => null,
    requirement: async () => null,
    response: async () => null,
    answer: async () => null,
  }, {
    listing: (userIds, limit) => estate.listLiveCodesOf(userIds, limit),
    provider: (userIds, limit) => trades.listLiveCodesOf(userIds, limit),
  });
  const premium = new PremiumService(new PremiumRepository(db as never));
  /** Owners holding the owner plan, standing in for billing. */
  const ownerPlans = new Set<string>();
  const reveals: RevealsService = new RevealsService(
    new RevealsRepository(db as never),
    // No projects in this suite: a project directory that finds nothing.
    {
      listing: estate,
      provider: trades,
      project: { findContactSubject: async () => null, listCodesPostedBy: async () => [] },
    },
    new NotificationsService(new NotificationsRepository()),
    blocks,
    new AgentApplicationsRepository(db as never),
    {
      monthlyRevealAllowance: () => premium.monthlyRevealAllowance(),
      ownerGivesFree: async (ownerUserId) => ownerPlans.has(ownerUserId),
    },
  );
  const inbox = async () =>
    (await pg.query<{ user_id: string; kind: string; title: string; body: string; link: string | null }>(
      'select user_id, kind, title, body, link from notifications.notifications order by created_at',
    )).rows;

  /** An account registered as a professional: an application in this status and type. */
  const professional = async (status = 'draft', agentType = 'independent_agent') => {
    const id = await user();
    await pg.query(
      `insert into identity.agent_applications (user_id, reference_number, agent_type, status) values ($1, $2, $3, $4)`,
      [id, `AGT-${id.slice(0, 8)}`, agentType, status],
    );
    return id;
  };
  const revealRows = async (subjectCode: string) =>
    (await pg.query<{ user_id: string; secondary_phone: string | null }>(
      'select user_id, secondary_phone from reveals.contact_reveals where subject_code = $1',
      [subjectCode],
    )).rows;

  return { pg, user, owner, estate, post, trades, reveals, blocks, inbox, professional, revealRows, ownerPlans };
}

test('a provider’s owner sees the lead too, alongside a listing’s', async () => {
  // Both directories feed one inbox: the owner's leads are matched on what
  // they post in each, through estate's and trades' services.
  const { pg, user, owner, post, trades, reveals } = await setup();
  const listing = await post('Flat');
  await pg.query(`insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')`);
  const provider = await trades.list(
    { businessName: 'Owner Plumbing', category: 'plumbers', locality: 'Vidyanagar', city: 'Hubballi', pincode: '580031' },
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
  await pg.query(`insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')`);
  const provider = await trades.list(
    { businessName: 'Draft Plumbing', category: 'plumbers', locality: 'Vidyanagar', city: 'Hubballi', pincode: '580031' },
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
  assert.equal(notice?.link, '/account/leads', 'opens where the buyer is listed');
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

// --- blocking (App Review 1.2) ---------------------------------------------

test('a blocked buyer cannot reveal again, and their lead leaves the owner’s Leads until unblocked', async () => {
  const { user, owner, post, reveals, blocks } = await setup();
  const buyer = await user('Pushy Buyer');
  const other = await user('Polite Buyer');
  const first = await post('Flat');
  const second = await post('Another flat');
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: first.listingCode });
  await reveals.reveal({ userId: other, subjectType: 'listing', subjectCode: first.listingCode });

  const lead = (await reveals.received(owner)).find((row) => row.buyerName === 'Pushy Buyer');
  assert.ok(lead);
  const block = await blocks.block(owner, { from: 'lead', ref: lead.id });
  assert.equal(block.label, 'Pushy Buyer', 'the label is the name the owner was already shown');

  // Leads, counts and status changes no longer see the buyer; the other buyer stays.
  assert.deepEqual((await reveals.received(owner)).map((row) => row.buyerName), ['Polite Buyer']);
  assert.deepEqual((await reveals.receivedCounts(owner)).map((row) => row.count), [1]);
  await assert.rejects(reveals.setLeadStatus(owner, lead.id, { status: 'called' }), { code: 'LEAD_NOT_FOUND' });

  // Neither a new number nor the one already revealed is handed out, and the refusal names no block.
  for (const listing of [first, second]) {
    const refusal = await reveals
      .reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode })
      .then(() => null, (error: unknown) => error);
    assert.ok(refusal instanceof Error);
    assert.equal((refusal as Error & { code?: string }).code, 'CONTACT_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(refusal), /\+91|block/i, 'no number and no mention of the block');
  }
  assert.equal(
    (await reveals.allowance(buyer)).revealsRemaining,
    FREE_MONTHLY_REVEALS - 1,
    'a refused reveal spends nothing',
  );

  await blocks.unblock(owner, block.id);
  assert.equal((await reveals.received(owner)).length, 2, 'unblocking brings the lead back');
  const again = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: second.listingCode });
  assert.equal(again.wasAlreadyRevealed, false);
});

test('blocking is refused for yourself, idempotent, and only from the owner’s own leads', async () => {
  const { user, owner, post, reveals, blocks } = await setup();
  const buyer = await user('Buyer');
  const stranger = await user('Stranger');
  const listing = await post('Flat');
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  const [lead] = await reveals.received(owner);
  assert.ok(lead);

  await assert.rejects(blocks.block(owner, { from: 'listing', ref: listing.listingCode }), { code: 'CANNOT_BLOCK_SELF' });
  await assert.rejects(blocks.block(stranger, { from: 'lead', ref: lead.id }), { code: 'BLOCK_TARGET_NOT_FOUND' });

  const first = await blocks.block(owner, { from: 'lead', ref: lead.id });
  const second = await blocks.block(owner, { from: 'lead', ref: lead.id });
  assert.equal(second.id, first.id, 'blocking twice is one block');
  assert.deepEqual((await blocks.list(owner)).map((row) => row.id), [first.id]);

  // Someone else's block id removes nothing.
  await blocks.unblock(stranger, first.id);
  assert.equal((await blocks.list(owner)).length, 1);

  // A buyer blocks the listing's owner from the listing page: one way, so the owner's leads are untouched.
  await blocks.block(buyer, { from: 'listing', ref: listing.listingCode });
  // The person as the listing page names them, not the listing's title.
  assert.deepEqual((await blocks.list(buyer)).map((row) => row.label), ['Owner']);
  assert.ok(JSON.stringify(await blocks.list(buyer)).match(/\+91/) === null, 'the list carries no number');
});

test('a block from a listing names its poster no more fully than the page, and never by a number', async () => {
  const { pg, user, owner, post, reveals } = await setup();
  const listing = await post('30x40 plot off Gokul Road');
  const named = async (fullName: string | null) => {
    await pg.query('update identity.users set full_name = $1 where id = $2', [fullName, owner]);
    return (await reveals.ownerOf('listing', listing.listingCode))?.label;
  };
  await user();

  assert.equal(await named('Manjunath Joshi'), 'Manjunath J.');
  assert.equal(await named(null), '30x40 plot off Gokul Road');
  assert.equal(await named('9876543210'), '30x40 plot off Gokul Road');
});

test('blocking someone from a listing hides their live listings and businesses, until unblocked', async () => {
  const { pg, user, owner, post, trades, blocks } = await setup();
  const buyer = await user('Buyer');
  const listing = await post('Flat');
  const other = await post('Another flat');
  const closed = await post('Rented flat');
  await pg.query(`update estate.listings set status = 'expired' where listing_code = $1`, [closed.listingCode]);
  await pg.query(`insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')`);
  const business = (businessName: string, category: string) =>
    trades.list({ businessName, category, locality: 'Vidyanagar', city: 'Hubballi', pincode: '580031' }, owner);
  const provider = await business('Owner Plumbing', 'plumbers');
  const paused = await business('Owner Painting', 'painting');
  await pg.query(`update trades.providers set status = 'paused' where listing_code = $1`, [paused.listingCode]);

  const nothing = { hiddenListingCodes: [], hiddenProviderCodes: [] };
  assert.deepEqual(await blocks.hiddenCodes(buyer), nothing, 'nobody blocked, nothing hidden');

  const block = await blocks.block(buyer, { from: 'listing', ref: listing.listingCode });
  const hidden = await blocks.hiddenCodes(buyer);
  assert.deepEqual([...hidden.hiddenListingCodes].sort(), [listing.listingCode, other.listingCode, closed.listingCode].sort());
  assert.equal(hidden.hiddenListingCodes.at(-1), closed.listingCode, 'live ones first');
  assert.deepEqual(hidden.hiddenProviderCodes, [provider.listingCode]);
  assert.ok(!JSON.stringify(hidden).includes(owner), 'no user id leaves the server');
  assert.deepEqual(await blocks.hiddenCodes(owner), nothing, 'one way: the blocked person sees no change');

  await blocks.unblock(buyer, block.id);
  assert.deepEqual(await blocks.hiddenCodes(buyer), nothing);
});

test('a block from the board or a response hides no listings, which would name an anonymous writer', async () => {
  const { pg, user, owner, post, blocks } = await setup();
  const buyer = await user('Buyer');
  await post('Flat');
  for (const place of ['board', 'board_phone', 'response']) {
    await pg.query(
      `insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place) values ($1, $2, 'Someone', $3)`,
      [buyer, owner, place],
    );
  }

  assert.equal((await blocks.list(buyer)).length, 3);
  assert.deepEqual(await blocks.hiddenCodes(buyer), { hiddenListingCodes: [], hiddenProviderCodes: [] });
});

// --- a listing's second number and the owner's agent preference (6a) ------

const SECOND = '+919845012345';

test('a reveal gives both numbers, again on re-opening and in the history; none when there is no second', async () => {
  const { user, post, reveals } = await setup();
  const listing = await post('Flat', { secondaryPhone: '98450 12345' });
  const plain = await post('Plain flat');
  const buyer = await user();

  const first = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(first.phone, '+919800000071');
  assert.equal(first.secondaryPhone, SECOND);
  const again = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(again.wasAlreadyRevealed, true);
  assert.equal(again.secondaryPhone, SECOND);

  const none = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: plain.listingCode });
  assert.ok(!('secondaryPhone' in none));

  const history = await reveals.history(buyer);
  assert.equal(history.find((entry) => entry.subjectCode === listing.listingCode)?.secondaryPhone, SECOND);
  assert.ok(!('secondaryPhone' in history.find((entry) => entry.subjectCode === plain.listingCode)!));
});

test('a blocked buyer gets neither number', async () => {
  const { user, owner, post, reveals, blocks, revealRows } = await setup();
  const first = await post('Flat');
  const second = await post('Second flat', { secondaryPhone: '98450 12345' });
  const buyer = await user('Pushy');
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: first.listingCode });
  const [lead] = await reveals.received(owner);
  await blocks.block(owner, { from: 'lead', ref: lead!.id });

  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: second.listingCode }),
    { code: 'CONTACT_UNAVAILABLE' },
  );
  assert.deepEqual(await revealRows(second.listingCode), []);
});

test('a buyer who already has the second number is refused it again once blocked; the owner never sees it', async () => {
  const { user, owner, post, reveals, blocks } = await setup();
  const listing = await post('Flat', { secondaryPhone: '98450 12345' });
  const buyer = await user('Pushy');
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  const [lead] = await reveals.received(owner);
  assert.ok(!JSON.stringify(await reveals.received(owner)).includes('9845012345'), 'the owner’s leads carry the second number');
  await blocks.block(owner, { from: 'lead', ref: lead!.id });

  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode }),
    { code: 'CONTACT_UNAVAILABLE' },
  );
  assert.ok(!JSON.stringify(await reveals.received(owner)).includes('9845012345'));
});

test('the second number counts under the same monthly limit', async () => {
  const { user, post, reveals, revealRows } = await setup();
  const buyer = await user();
  for (let index = 0; index < FREE_MONTHLY_REVEALS; index += 1) {
    const other = await post(`Flat ${index}`);
    await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: other.listingCode });
  }
  const listing = await post('Flat with two numbers', { secondaryPhone: '98450 12345' });

  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode }),
    { code: 'REVEAL_QUOTA_REACHED' },
  );
  assert.deepEqual(await revealRows(listing.listingCode), []);
});

test('an owner who turns agents away refuses any registered agent or builder, without using a reveal', async () => {
  const { pg, user, post, reveals, professional, revealRows } = await setup();
  const listing = await post('Owner only', { shareWithAgents: false, secondaryPhone: '98450 12345' });

  for (const [status, type] of [
    ['draft', 'independent_agent'],
    ['approved', 'independent_agent'],
    ['submitted', 'builder_representative'],
    // "Registered" means any status (user decision 2026-12-13), a rejected application included.
    ['rejected', 'developer_representative'],
  ] as const) {
    const pro = await professional(status, type);
    await assert.rejects(
      reveals.reveal({ userId: pro, subjectType: 'listing', subjectCode: listing.listingCode }),
      { code: 'OWNER_PREFERS_NO_AGENTS', statusCode: 403 },
    );
    assert.equal((await reveals.allowance(pro)).revealsRemaining, FREE_MONTHLY_REVEALS);
  }
  // An agent by account role, with no application on file, is an agent too.
  const byRole = await user();
  await pg.query(`update identity.users set role = 'agent' where id = $1`, [byRole]);
  await assert.rejects(
    reveals.reveal({ userId: byRole, subjectType: 'listing', subjectCode: listing.listingCode }),
    { code: 'OWNER_PREFERS_NO_AGENTS', statusCode: 403 },
  );
  assert.equal((await reveals.allowance(byRole)).revealsRemaining, FREE_MONTHLY_REVEALS);
  assert.deepEqual(await revealRows(listing.listingCode), []);
});

test('an owner who turns agents away still answers ordinary buyers and other owners', async () => {
  const { user, estate, post, reveals } = await setup();
  const listing = await post('Owner only', { shareWithAgents: false, secondaryPhone: '98450 12345' });
  const buyer = await user();
  // Posts owner listings of their own, but never applied as a professional.
  const otherOwner = await user();
  await estate.submit(
    {
      title: 'My own flat',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      monthlyRentPaise: 12_000_00,
    },
    otherOwner,
  );

  const given = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(given.secondaryPhone, SECOND);
  const toOwner = await reveals.reveal({ userId: otherOwner, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(toOwner.secondaryPhone, SECOND);
});

test('an agent may reveal a listing open to agents, and keeps it after the owner changes their mind', async () => {
  const { owner, estate, post, reveals, professional } = await setup();
  const listing = await post('Open flat', { secondaryPhone: '98450 12345' });
  const pro = await professional('approved');

  const first = await reveals.reveal({ userId: pro, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(first.secondaryPhone, SECOND);

  await estate.update(listing.id, owner, { shareWithAgents: false });
  const again = await reveals.reveal({ userId: pro, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.equal(again.wasAlreadyRevealed, true);
  assert.equal(again.phone, first.phone);
  assert.equal(again.secondaryPhone, SECOND);
});

/** Sets the allowance the way the admin screen does, in the one settings row. */
async function setAllowance(pg: PGlite, freeMonthlyReveals: number) {
  await pg.query('update premium.settings set free_monthly_reveals = $1', [freeMonthlyReveals]);
}

test('a new database gives every account five reveals a month', async () => {
  const { user, reveals } = await setup();

  assert.deepEqual(await reveals.allowance(await user()), { monthlyQuota: 5, revealsRemaining: 5, resetsAt: startOfNextMonth(new Date()).toISOString() });
});

test('the monthly allowance is the one the admin set', async () => {
  const { pg, user, post, reveals } = await setup();
  await setAllowance(pg, 7);
  const buyer = await user();
  const listings = [];
  for (let index = 0; index < 8; index += 1) listings.push(await post(`Flat ${index}`));

  for (const listing of listings.slice(0, 7)) {
    await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  }
  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listings[7]!.listingCode }),
    {
      code: 'REVEAL_QUOTA_REACHED',
      message: `You have used all 7 contact reveals this month. They come back on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(startOfNextMonth(new Date()))}.`,
    },
  );
  assert.deepEqual(await reveals.allowance(buyer), { monthlyQuota: 7, revealsRemaining: 0, resetsAt: startOfNextMonth(new Date()).toISOString() });
});

test('lowering the allowance mid-month leaves none, takes nothing back, and re-opening stays free', async () => {
  const { pg, user, post, reveals, revealRows } = await setup();
  const buyer = await user();
  const listings = [];
  for (let index = 0; index < 5; index += 1) listings.push(await post(`Flat ${index}`));
  for (const listing of listings.slice(0, 4)) {
    await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  }

  await setAllowance(pg, 2);

  assert.deepEqual(await reveals.allowance(buyer), { monthlyQuota: 2, revealsRemaining: 0, resetsAt: startOfNextMonth(new Date()).toISOString() });
  const again = await reveals.reveal({
    userId: buyer,
    subjectType: 'listing',
    subjectCode: listings[0]!.listingCode,
  });
  assert.equal(again.wasAlreadyRevealed, true, 'a number already given stays given');
  await assert.rejects(
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listings[4]!.listingCode }),
    { code: 'REVEAL_QUOTA_REACHED' },
  );
  assert.equal((await revealRows(listings[0]!.listingCode)).length, 1, 'nothing taken back');
});

test('an owner plan makes the number free: an asker with none left still gets it, and it is not counted', async () => {
  const { pg, user, owner, post, reveals, ownerPlans } = await setup();
  const allowance = await reveals.allowance(await user());
  const buyer = await user('Asha');
  for (let n = 0; n < allowance.monthlyQuota; n += 1) {
    await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: (await post(`Flat ${n}`)).listingCode });
  }
  const free = await post('Owner-plan flat');
  await assert.rejects(
    () => reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: free.listingCode }),
    /used all/i,
  );

  ownerPlans.add(owner);
  const revealed = await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: free.listingCode });

  assert.ok(revealed.phone);
  assert.equal((await reveals.allowance(buyer)).revealsRemaining, 0, 'the free one was not counted');
  const rows = await pg.query<{ is_free: boolean }>(
    'select is_free from reveals.contact_reveals where subject_code = $1',
    [free.listingCode],
  );
  assert.deepEqual(rows.rows, [{ is_free: true }]);
});

test('a disabled owner’s numbers are given to nobody new, and cost nothing to ask for', async () => {
  const { pg, user, owner, post, reveals, revealRows, inbox } = await setup();
  const listing = await post('Flat', { secondaryPhone: '+919800009999' });
  const buyer = await user('Asha');
  await pg.query('update identity.users set disabled_at = now() where id = $1', [owner]);
  const ask = () =>
    reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  await assert.rejects(ask, /no longer available/i);
  assert.deepEqual(await revealRows(listing.listingCode), []);
  assert.deepEqual(await inbox(), []);
  assert.equal((await reveals.allowance(buyer)).revealsRemaining, FREE_MONTHLY_REVEALS);

  await pg.query('update identity.users set disabled_at = null where id = $1', [owner]);
  assert.equal((await ask()).phone, '+919800000071', 'back once staff restore the account');
});

test('an owner can reach every lead, not only the newest 50', async () => {
  const { pg, owner, post, reveals } = await setup();
  const listing = await post('Flat');
  await pg.query(
    `with buyers as (
       insert into identity.users (phone) select '+9197000' || (10000 + n) from generate_series(1, 60) n returning id
     ), asked as (
       insert into reveals.contact_reveals (user_id, subject_type, subject_code, subject_name, phone, shared_with_owner)
       select id, 'listing', $1, 'Flat', '+919800000071', true from buyers
     )
     insert into reveals.enquiries (user_id, subject_type, subject_code, subject_name, message)
     select id, 'listing', $1, 'Flat', 'Is it still free?' from buyers`,
    [listing.listingCode],
  );

  const leads = await reveals.received(owner);

  assert.equal(leads.filter((lead) => lead.kind === 'reveal').length, 60);
  assert.equal(leads.filter((lead) => lead.kind === 'enquiry').length, 60);
});

test('two taps at once on the same number are one reveal, not an error', async () => {
  const { user, owner, post, reveals, inbox, revealRows } = await setup();
  const listing = await post('Flat', { secondaryPhone: '9845012345' });
  const buyer = await user();
  const press = () => reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  const [first, second] = await Promise.all([press(), press()]);

  assert.deepEqual([first.wasAlreadyRevealed, second.wasAlreadyRevealed].sort(), [false, true]);
  assert.equal(second.phone, first.phone);
  assert.equal(second.secondaryPhone, '+919845012345');
  assert.equal(second.revealsRemaining, FREE_MONTHLY_REVEALS - 1);
  assert.equal((await revealRows(listing.listingCode)).length, 1);
  assert.equal((await inbox()).length, 1, 'the owner is told once');
  assert.equal((await reveals.received(owner)).length, 1);
});

test('a second tap that used the last reveal still gets the number', async () => {
  const { pg, user, post, reveals } = await setup();
  await pg.query('update premium.settings set free_monthly_reveals = 1');
  const listing = await post('Flat');
  const buyer = await user();
  const press = () => reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });

  const [first, second] = await Promise.all([press(), press()]);

  assert.equal(second.phone, first.phone);
  assert.deepEqual([first.revealsRemaining, second.revealsRemaining], [0, 0]);
});

// --- messaging a property owner --------------------------------------------

const ASK = 'Is this flat still available from next month?';
const enquiry = (userId: string, subjectCode: string) => ({
  userId,
  subjectType: 'listing',
  subjectCode,
  message: ASK,
});

test('a buyer messages a property owner: a lead with their message, and nothing of the owner’s comes back', async () => {
  const { pg, user, owner, post, reveals, blocks, inbox } = await setup();
  const listing = await post('Flat');
  const buyer = await user('Asha');

  const sent = await reveals.enquire(enquiry(buyer, listing.listingCode));

  assert.deepEqual(sent, { subjectType: 'listing', subjectCode: listing.listingCode, name: 'Flat' });
  assert.deepEqual(
    (await inbox()).map((row) => [row.user_id, row.kind]),
    [[owner, 'enquiry_received']],
  );
  const [lead] = await reveals.received(owner);
  assert.equal(lead?.kind, 'enquiry');
  assert.equal(lead.message, ASK);
  assert.equal(lead.buyerName, 'Asha');
  assert.deepEqual(await reveals.receivedCounts(owner), [
    { subjectType: 'listing', subjectCode: listing.listingCode, count: 1 },
  ]);
  // Asking for the number too is still one person.
  await reveals.reveal({ userId: buyer, subjectType: 'listing', subjectCode: listing.listingCode });
  assert.deepEqual((await reveals.receivedCounts(owner)).map((row) => row.count), [1]);
  await assert.rejects(reveals.enquire(enquiry(buyer, listing.listingCode)), {
    code: 'ENQUIRY_ALREADY_SENT',
    message: 'You have already messaged the owner about this property. They have your number and can call you.',
  });

  await reveals.setLeadStatus(owner, lead.id, { status: 'called' });
  const reports = leadReportsStore(new RevealsRepository(drizzle(pg) as never), reveals);
  assert.equal(
    await reports.report({ code: lead.id, reporterUserId: owner, reason: 'abusive', note: null }),
    'received',
  );
  await blocks.block(owner, { from: 'lead', ref: lead.id });
  assert.deepEqual(await reveals.received(owner), []);
  assert.deepEqual(await reveals.receivedCounts(owner), []);
  const other = await post('Another flat');
  await assert.rejects(reveals.enquire(enquiry(buyer, other.listingCode)), { code: 'CONTACT_UNAVAILABLE' });
});

test('a property message is refused as a reveal would be', async () => {
  const { pg, user, owner, post, reveals, professional, inbox } = await setup();
  const listing = await post('Flat', { shareWithAgents: false });
  const gone = { code: 'SUBJECT_NOT_FOUND', message: 'That listing is no longer available.' };

  await assert.rejects(reveals.enquire(enquiry(owner, listing.listingCode)), {
    code: 'OWN_SUBJECT',
    message: 'This is your own listing.',
  });
  await assert.rejects(reveals.enquire(enquiry(await professional(), listing.listingCode)), {
    code: 'OWNER_PREFERS_NO_AGENTS',
  });
  await assert.rejects(reveals.enquire(enquiry(await user(), 'PROP-2026-999999')), gone);

  await pg.query('update identity.users set disabled_at = now() where id = $1', [owner]);
  await assert.rejects(reveals.enquire(enquiry(await user(), listing.listingCode)), gone);
  await pg.query('update identity.users set disabled_at = null where id = $1', [owner]);

  for (const status of ['paused', 'unavailable', 'pending_review']) {
    await pg.query('update estate.listings set status = $1', [status]);
    await assert.rejects(reveals.enquire(enquiry(await user(), listing.listingCode)), gone, status);
  }
  assert.deepEqual(await inbox(), []);
});

test('property and project messages share one daily limit', async () => {
  const { pg, user, post, reveals } = await setup();
  const listing = await post('Flat');
  const buyer = await user();
  await pg.query(
    `insert into reveals.enquiries (user_id, subject_type, subject_code, subject_name, message)
     select $1, 'project', 'PRJ-' || n, 'Project', 'Is it still free?' from generate_series(1, 10) n`,
    [buyer],
  );

  await assert.rejects(reveals.enquire(enquiry(buyer, listing.listingCode)), { code: 'ENQUIRY_DAILY_LIMIT' });
});
