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
import { AuditRepository } from '../../admin/audit.repository.js';
import { eraseEstateAccount } from '../account-erasure.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { RequirementsRepository, SHARED_NUMBER_CAP_STARTED_AT } from './requirements.repository.js';
import { RequirementsService } from './requirements.service.js';
import { ResponseReportsRepository } from '../reports/requirement-reports.repository.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * The property onboarding spec, part 1e: a buyer or tenant posts what they are
 * looking for. Approved agents and builders, and owners with a live listing,
 * can browse it without the buyer's name or number and respond; the buyer
 * decides per requirement whether responders get their number (decided
 * 2026-12-12).
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const WANT = {
  intent: 'buy',
  propertyTypes: ['apartment', 'independent_house'],
  city: 'Hubballi',
  localities: ['Vidyanagar', 'Gokul Road'],
  budgetMinPaise: 40_00_000_00,
  budgetMaxPaise: 70_00_000_00,
  bedrooms: [2, 3],
  furnishing: ['semi_furnished'],
  possession: 'ready',
  contactPreference: 'share_phone',
  note: 'Near a school, east facing preferred',
} as const;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  let phone = 9800000700;
  const user = async (name = 'Asha Rao') =>
    (
      await pg.query<{ id: string }>(`insert into identity.users (phone, full_name) values ($1, $2) returning id`, [
        `+91${(phone += 1)}`,
        name,
      ])
    ).rows[0]!.id;
  const buyer = await user('Meera Joshi');
  const agent = await user('Ravi Kulkarni');
  const owner = await user('Suresh Patil');
  const stranger = await user('Anil Desai');
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status, wizard_data)
     values ($1, 'AG-TEST-1', 'independent_agent', 'approved', '{"professional":{"publicDisplayName":"Sunrise Realty"}}')`,
    [agent],
  );
  const estate = new EstateService(new EstateRepository(db as never));
  const listing = await estate.submit(
    {
      title: 'Three bedroom flat',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 60_00_000_00,
    } as never,
    owner,
  );
  // A moderator has checked it: only a checked listing opens the board.
  await pg.query(`update estate.listings set reviewed_at = now() where id = $1`, [listing.id]);
  const phones = new Map<string, string>([[buyer, '+919800000701']]);
  const requirements = new RequirementsService(
    new RequirementsRepository(db as never),
    async (userId) => phones.get(userId) ?? null,
    new NotificationsService(new NotificationsRepository()),
  );
  const inbox = async (userId: string) =>
    (await pg.query<{ kind: string; body: string }>(`select kind, body from notifications.notifications where user_id = $1`, [userId])).rows;
  return { db, pg, buyer, agent, owner, stranger, estate, listing, requirements, inbox };
}

const as = (id: string) => ({ id, staffRoles: [] });

test('a buyer posts what they want and sees it in their own list', async () => {
  const { buyer, requirements } = await setup();

  const posted = await requirements.create(buyer, WANT as never);

  assert.equal(posted.status, 'open');
  assert.deepEqual(posted.propertyTypes, ['apartment', 'independent_house']);
  const mine = await requirements.listMine(buyer);
  assert.deepEqual(mine.map((item) => [item.id, item.responseCount]), [[posted.id, 0]]);
});

test('the wishes must make sense', async () => {
  const { buyer, requirements } = await setup();

  await assert.rejects(requirements.create(buyer, { ...WANT, budgetMinPaise: 90_00_000_00 } as never), {
    code: 'BUDGET_RANGE',
  });
  await assert.rejects(requirements.create(buyer, { ...WANT, intent: 'rent', possession: 'ready' } as never), {
    code: 'POSSESSION_FOR_BUY_ONLY',
  });
});

test('a phone number typed into the note does not reach agents', async () => {
  const { buyer, agent, requirements } = await setup();
  await requirements.create(buyer, { ...WANT, note: 'Call me on 98450 12345' } as never);

  const { items } = await requirements.browse(as(agent), {});

  assert.doesNotMatch(items[0]!.note ?? '', /98450|12345/);
});

test('a number in the city or a locality is refused on post and on edit', async () => {
  const { buyer, requirements } = await setup();
  const city = { code: 'CITY_HAS_CONTACT_DETAILS', message: /from the city/ };
  const localities = { code: 'LOCALITIES_HAS_CONTACT_DETAILS', message: /from the localities/ };

  await assert.rejects(requirements.create(buyer, { ...WANT, city: 'Hubballi 98450/12345' } as never), city);
  await assert.rejects(
    requirements.create(buyer, { ...WANT, localities: ['Vidyanagar', 'rahul at gmail dot com'] } as never),
    localities,
  );
  // Split across two places, agents still read one number.
  await assert.rejects(requirements.create(buyer, { ...WANT, localities: ['98450', '12345'] } as never), localities);
  const posted = await requirements.create(buyer, { ...WANT, localities: ['Vidyanagar', 'Gokul Road 2nd cross'] } as never);
  await assert.rejects(requirements.update(buyer, posted.id, { localities: ['t.me/rahul99'] } as never), localities);
  await assert.rejects(requirements.update(buyer, posted.id, { city: 'WhatsApp 9845012345' } as never), city);
  assert.deepEqual((await requirements.listMine(buyer)).map((item) => item.localities), [['Vidyanagar', 'Gokul Road 2nd cross']]);
});

test('only approved agents and owners with a live listing can browse, and never see who the buyer is', async () => {
  const { pg, buyer, agent, owner, stranger, requirements, estate } = await setup();
  await requirements.create(buyer, WANT as never);
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, stranger);
  assert.equal(draft.status, 'draft');

  await assert.rejects(requirements.browse(as(stranger), {}), { code: 'REQUIREMENTS_FOR_SELLERS' });
  await assert.rejects(requirements.browse(as(buyer), {}), { code: 'REQUIREMENTS_FOR_SELLERS' });
  // Live but not yet checked: anyone can post one, so it opens nothing.
  const unchecked = await estate.submit(
    { title: 'Two bedroom flat', purpose: 'sale', propertyType: 'apartment', localityPublic: 'Gokul Road', city: 'Hubballi', state: 'Karnataka', relationship: 'owner', salePricePaise: 40_00_000_00 } as never,
    stranger,
  );
  assert.equal(unchecked.status, 'published');
  await assert.rejects(requirements.browse(as(stranger), {}), { code: 'REQUIREMENTS_FOR_SELLERS' });
  // A checked listing posted as an agent vets the listing, not the poster: only an approved application does that.
  await pg.query(`update estate.listings set relationship = 'authorized_agent', reviewed_at = now() where id = $1`, [unchecked.id]);
  await assert.rejects(requirements.browse(as(stranger), {}), { code: 'REQUIREMENTS_FOR_SELLERS' });
  for (const viewer of [agent, owner]) {
    const { items, total } = await requirements.browse(as(viewer), { city: 'Hubballi' });
    assert.equal(total, 1);
    const shown = JSON.stringify(items[0]);
    assert.doesNotMatch(shown, /Meera|9800000701|userId/);
    assert.equal(items[0]!.buyerPhone, null);
  }
  assert.equal((await requirements.browse({ id: stranger, staffRoles: ['head_admin'] }, {})).total, 1);
});

test('responding shares the buyer\'s number only when the buyer chose that', async () => {
  const { buyer, agent, owner, listing, requirements } = await setup();
  const shares = await requirements.create(buyer, WANT as never);
  const inApp = await requirements.create(buyer, { ...WANT, contactPreference: 'in_app' } as never);

  const reply = await requirements.respond(as(agent), shares.id, { message: 'I have three flats that fit.' } as never);
  assert.equal(reply.buyerPhone, '+919800000701');
  const quiet = await requirements.respond(as(owner), inApp.id, {
    message: 'Mine is on Gokul Road.',
    listingCode: listing.listingCode,
  } as never);
  assert.equal(quiet.buyerPhone, null);

  const seenByAgent = (await requirements.browse(as(agent), {})).items;
  assert.equal(seenByAgent.find((item) => item.id === shares.id)!.buyerPhone, '+919800000701');
  assert.equal(seenByAgent.find((item) => item.id === inApp.id)!.buyerPhone, null);
  const seenByOwner = (await requirements.browse(as(owner), {})).items;
  assert.equal(seenByOwner.find((item) => item.id === shares.id)!.buyerPhone, null, 'the owner did not respond to it');
});

test('one response each, never to your own, and only with your own live listing', async () => {
  const { buyer, agent, owner, listing, requirements } = await setup();
  const wanted = await requirements.create(buyer, WANT as never);
  const agentsOwn = await requirements.create(agent, WANT as never);

  await requirements.respond(as(agent), wanted.id, { message: 'Hello' } as never);
  await assert.rejects(requirements.respond(as(agent), wanted.id, { message: 'Again' } as never), {
    code: 'ALREADY_RESPONDED',
  });
  await assert.rejects(requirements.respond(as(agent), agentsOwn.id, { message: 'Me' } as never), {
    code: 'OWN_REQUIREMENT',
  });
  const second = await requirements.create(buyer, { ...WANT, city: 'Dharwad' } as never);
  await assert.rejects(
    requirements.respond(as(agent), second.id, { message: 'Hi', listingCode: listing.listingCode } as never),
    { code: 'LISTING_NOT_YOURS' },
  );
  await requirements.respond(as(owner), second.id, { message: 'Mine', listingCode: listing.listingCode } as never);
});

test('the buyer is told about a response and sees who it was from', async () => {
  const { buyer, agent, owner, listing, requirements, inbox } = await setup();
  const wanted = await requirements.create(buyer, WANT as never);

  await requirements.respond(as(agent), wanted.id, { message: 'Call me, 98450 12345' } as never);
  await requirements.respond(as(owner), wanted.id, { message: 'See my flat', listingCode: listing.listingCode } as never);

  const responses = await requirements.responses(buyer, wanted.id);
  assert.deepEqual(
    responses.map((item) => [item.responderName, item.responderKind, item.listingCode]).sort(),
    [
      ['Sunrise Realty', 'agent', null],
      ['Suresh P.', 'owner', listing.listingCode],
    ],
  );
  assert.ok(responses.every((item) => !/98450/.test(item.message)));
  assert.equal((await inbox(buyer)).filter((row) => row.kind === 'requirement_response').length, 2);
  await assert.rejects(requirements.responses(agent, wanted.id), { code: 'REQUIREMENT_NOT_FOUND' });
  assert.equal((await requirements.listMine(buyer))[0]!.responseCount, 2);
});

test('closed and removed requirements leave the browse list, and a removed one is locked', async () => {
  const { buyer, agent, stranger, requirements } = await setup();
  const closed = await requirements.create(buyer, WANT as never);
  const removed = await requirements.create(buyer, { ...WANT, city: 'Dharwad' } as never);

  await requirements.update(buyer, closed.id, { status: 'closed' } as never);
  await requirements.adminRemove(stranger, removed.id, 'Not a real requirement');

  assert.equal((await requirements.browse(as(agent), {})).total, 0);
  await assert.rejects(requirements.respond(as(agent), closed.id, { message: 'Hi' } as never), {
    code: 'REQUIREMENT_NOT_FOUND',
  });
  await assert.rejects(requirements.update(buyer, removed.id, { status: 'open' } as never), {
    code: 'REQUIREMENT_REMOVED',
  });
  await requirements.update(buyer, closed.id, { status: 'open' } as never);
  assert.equal((await requirements.browse(as(agent), {})).total, 1);
});

test('a buyer can keep only so many requirements open', async () => {
  const { buyer, requirements } = await setup();
  for (let index = 0; index < 10; index += 1) await requirements.create(buyer, WANT as never);

  await assert.rejects(requirements.create(buyer, WANT as never), { code: 'TOO_MANY_REQUIREMENTS' });
});

test('posting or reopening requirements all at once cannot get past the open cap', async () => {
  const { pg, buyer, requirements } = await setup();
  const openCount = async () =>
    (await pg.query(`select 1 from estate.buyer_requirements where user_id = $1 and status = 'open'`, [buyer])).rows.length;

  const created = await Promise.allSettled(Array.from({ length: 15 }, () => requirements.create(buyer, WANT as never)));
  assert.equal(created.filter((result) => result.status === 'fulfilled').length, 10);
  assert.equal(await openCount(), 10);

  // Close three, post three more, then try to reopen the three closed ones at once.
  const mine = await requirements.listMine(buyer);
  const closed = mine.slice(0, 3);
  for (const requirement of closed) await requirements.update(buyer, requirement.id, { status: 'closed' } as never);
  for (let index = 0; index < 3; index += 1) await requirements.create(buyer, WANT as never);
  await requirements.update(buyer, mine[3]!.id, { status: 'closed' } as never);

  const reopened = await Promise.allSettled(
    closed.map((requirement) => requirements.update(buyer, requirement.id, { status: 'open' } as never)),
  );
  assert.equal(reopened.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(await openCount(), 10);
});

test('deleting an account removes its requirements and the responses it wrote', async () => {
  const { db, pg, buyer, agent, requirements } = await setup();
  const theirs = await requirements.create(buyer, WANT as never);
  const agentsOwn = await requirements.create(agent, { ...WANT, city: 'Dharwad' } as never);
  await requirements.respond(as(agent), theirs.id, { message: 'Hello' } as never);
  await requirements.respond({ id: buyer, staffRoles: ['head_admin'] }, agentsOwn.id, { message: 'From the buyer' } as never);

  await db.transaction((tx) => eraseEstateAccount(tx as never, agent, '+919800000000'));

  const left = async (sql: string, id: string) => (await pg.query(sql, [id])).rows.length;
  assert.equal(await left(`select 1 from estate.buyer_requirements where user_id = $1`, agent), 0);
  assert.equal(await left(`select 1 from estate.requirement_responses where responder_user_id = $1`, agent), 0);
  assert.equal(await left(`select 1 from estate.buyer_requirements where user_id = $1`, buyer), 1);
});

test('a buyer who blocked a lister is neither shown to them nor gives them a number', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const posted = await requirements.create(buyer, WANT as never);
  await pg.query(`insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label) values ($1, $2, 'x')`, [
    buyer,
    agent,
  ]);

  assert.equal((await requirements.browse(as(agent), {})).total, 0);
  await assert.rejects(requirements.respond(as(agent), posted.id, { message: 'I have a flat for you' }), {
    code: 'REQUIREMENT_NOT_FOUND',
  });
});

/** Open requirements by SQL: one buyer may only keep ten open through the service. */
async function manyWanted(pg: PGlite, buyer: string, count: number, preference = 'share_phone') {
  const { rows } = await pg.query<{ id: string }>(
    `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
     select $1, 'buy', '{apartment}', 'Hubballi', $3 from generate_series(1, $2::int) returning id`,
    [buyer, count, preference],
  );
  return rows.map((row) => row.id);
}

const hello = { message: 'I have a flat that fits' };
const overLimit = { statusCode: 429, code: 'SHARED_NUMBERS_DAILY_LIMIT', retryAfterSeconds: 86_400, message: /try again tomorrow/ };

test('a lister gets only 20 shared numbers a day, and nothing is recorded past that', async () => {
  const { db, pg, buyer, agent, owner, requirements } = await setup();
  const ids = await manyWanted(pg, buyer, 22);
  for (const id of ids.slice(0, 20)) {
    assert.equal((await requirements.respond(as(agent), id, hello)).buyerPhone, '+919800000701');
  }

  await assert.rejects(requirements.respond(as(agent), ids[20]!, hello), overLimit);

  assert.equal((await pg.query(`select 1 from estate.requirement_responses where requirement_id = $1`, [ids[20]])).rows.length, 0);
  const { items } = await requirements.browse(as(agent), { limit: 50 });
  assert.equal(items.find((item) => item.id === ids[20])!.buyerPhone, null);
  assert.equal(items.filter((item) => item.buyerPhone).length, 20);
  assert.deepEqual(await new AuditRepository(db as never, { error: () => {} }).list(), [], 'the cap records stay out of the admin log');
  // A repeat is still a repeat, an in_app answer is not held back, and the cap is per lister.
  await assert.rejects(requirements.respond(as(agent), ids[0]!, hello), { code: 'ALREADY_RESPONDED' });
  const [inApp] = await manyWanted(pg, buyer, 1, 'in_app');
  assert.equal((await requirements.respond(as(agent), inApp!, hello)).buyerPhone, null);
  assert.equal((await requirements.respond(as(owner), ids[20]!, hello)).buyerPhone, '+919800000701');
});

test('in_app answers do not count towards the cap', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  for (const id of await manyWanted(pg, buyer, 25, 'in_app')) await requirements.respond(as(agent), id, hello);
  const [shared] = await manyWanted(pg, buyer, 1);

  assert.equal((await requirements.respond(as(agent), shared!, hello)).buyerPhone, '+919800000701');
});

test('answers sent at the same moment cannot pass the cap', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const ids = await manyWanted(pg, buyer, 26);

  const results = await Promise.allSettled(ids.map((id) => requirements.respond(as(agent), id, hello)));

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 20);
  assert.ok(results.every((result) => result.status === 'fulfilled' || result.reason.code === 'SHARED_NUMBERS_DAILY_LIMIT'));
  assert.equal((await pg.query(`select 1 from estate.requirement_responses`)).rows.length, 20);
});

test('deleting, closing, reopening or switching requirements does not hand the allowance back', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const ids = await manyWanted(pg, buyer, 21);
  for (const id of ids.slice(0, 20)) await requirements.respond(as(agent), id, hello);

  for (const id of ids.slice(0, 5)) await requirements.deleteOwned(buyer, id);
  await pg.query(`update estate.buyer_requirements set contact_preference = 'in_app' where id = any($1)`, [ids.slice(5, 10)]);
  await pg.query(`update estate.buyer_requirements set status = 'closed' where id = any($1)`, [ids.slice(10, 15)]);
  await pg.query(`update estate.buyer_requirements set status = 'open' where id = any($1)`, [ids.slice(10, 15)]);

  await assert.rejects(requirements.respond(as(agent), ids[20]!, hello), overLimit);
  // A number already given stays given.
  const { items } = await requirements.browse(as(agent), { limit: 50 });
  assert.equal(items.find((item) => item.id === ids[12])!.buyerPhone, '+919800000701');
});

const DAY_MS = 86_400_000;
const respondedAt = (pg: PGlite, offsetMs: number) =>
  pg.query(`update estate.requirement_responses set created_at = $1`, [
    new Date(SHARED_NUMBER_CAP_STARTED_AT.getTime() + offsetMs).toISOString(),
  ]);
const claims = async (pg: PGlite) =>
  (await pg.query(`select 1 from audit.entries where action = 'requirement.phone_shared'`)).rows.length;

test('buyers switching answered requirements to share_phone cost the lister nothing and show no number', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  for (const id of await manyWanted(pg, buyer, 20, 'in_app')) await requirements.respond(as(agent), id, hello);
  await respondedAt(pg, DAY_MS);
  await pg.query(`update estate.buyer_requirements set contact_preference = 'share_phone'`);

  const { items } = await requirements.browse(as(agent), { limit: 50 });

  assert.equal(items.filter((item) => item.hasResponded).length, 20);
  assert.ok(items.every((item) => item.buyerPhone === null));
  assert.equal(await claims(pg), 0);
  const [fresh] = await manyWanted(pg, buyer, 1);
  assert.equal((await requirements.respond(as(agent), fresh!, hello)).buyerPhone, '+919800000701');
});

test('a claimed response after the cutoff still shows its number on browse', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const [id] = await manyWanted(pg, buyer, 1);
  await requirements.respond(as(agent), id!, hello);
  await respondedAt(pg, DAY_MS);

  assert.equal((await requirements.browse(as(agent), {})).items[0]!.buyerPhone, '+919800000701');
});

test('a response from before the cap shows its number without a claim, and browsing records none', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const [id] = await manyWanted(pg, buyer, 1);
  await pg.query(`insert into estate.requirement_responses (requirement_id, responder_user_id, message) values ($1, $2, 'hi')`, [id, agent]);

  await respondedAt(pg, -1);
  assert.equal((await requirements.browse(as(agent), {})).items[0]!.buyerPhone, '+919800000701');
  await respondedAt(pg, 0);
  assert.equal((await requirements.browse(as(agent), {})).items[0]!.buyerPhone, null);
  assert.equal(await claims(pg), 0);
});

test('an id typed in capitals is still one requirement, and costs one number', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  const [id] = await manyWanted(pg, buyer, 1);

  await requirements.respond(as(agent), id!.toUpperCase(), hello);
  const { items } = await requirements.browse(as(agent), { limit: 50 });

  assert.equal(items[0]!.buyerPhone, '+919800000701');
  const { rows } = await pg.query<{ subject_id: string }>(`select subject_id from audit.entries where action = 'requirement.phone_shared'`);
  assert.deepEqual(rows, [{ subject_id: id }]);
});

test('the 24 hours roll: numbers given more than a day ago no longer count', async () => {
  const { pg, buyer, agent, requirements } = await setup();
  await pg.query(
    `insert into audit.entries (actor_user_id, action, subject_type, subject_id, created_at)
     select $1, 'requirement.phone_shared', 'buyer_requirement', 'old-' || n, now() - interval '25 hours'
     from generate_series(1, 20) n`,
    [agent],
  );
  const [fresh] = await manyWanted(pg, buyer, 1);

  assert.equal((await requirements.respond(as(agent), fresh!, hello)).buyerPhone, '+919800000701');
});

// --- answering someone who responded ----------------------------------------

/** A buyer who keeps their number back, and one response from the agent to answer. */
async function answerable() {
  const world = await setup();
  const { buyer, agent, requirements } = world;
  const wanted = await requirements.create(buyer, { ...WANT, contactPreference: 'in_app' } as never);
  await requirements.respond(as(agent), wanted.id, { message: 'I have three flats that fit.' } as never);
  const [response] = await requirements.responses(buyer, wanted.id);
  const reply = (message?: string) => requirements.reply(buyer, wanted.id, response!.id, { message });
  return { ...world, wanted, response: response!, reply };
}

test('a buyer answers a response: that responder alone gets their number and message', async () => {
  const { buyer, agent, owner, requirements, wanted, response, reply, inbox } = await answerable();
  assert.deepEqual([response.repliedAt, response.replyMessage], [null, null]);
  assert.deepEqual(await requirements.answers(agent), []);

  await reply('  Please call after 6pm  ');

  const [answer] = await requirements.answers(agent);
  assert.deepEqual(answer, {
    responseId: response.id,
    requirementId: wanted.id,
    city: 'Hubballi',
    intent: 'buy',
    propertyTypes: ['apartment', 'independent_house'],
    buyerName: 'Meera Joshi',
    buyerPhone: '+919800000701',
    message: 'Please call after 6pm',
    repliedAt: answer!.repliedAt,
  });
  const [seen] = await requirements.responses(buyer, wanted.id);
  assert.deepEqual([seen!.repliedAt, seen!.replyMessage], [answer!.repliedAt, 'Please call after 6pm']);
  assert.deepEqual(await requirements.answers(owner), [], 'nobody else is given the number');
  assert.deepEqual(
    (await inbox(agent)).filter((row) => row.kind === 'requirement_answered'),
    [{ kind: 'requirement_answered', body: 'A buyer answered what you sent about their requirement in Hubballi.' }],
  );
  await assert.rejects(reply('again'), { code: 'ALREADY_ANSWERED' });

  // Closing the requirement does not take back what the buyer chose to share.
  await requirements.update(buyer, wanted.id, { status: 'closed' } as never);
  assert.equal((await requirements.answers(agent)).length, 1);
});

test('an answer needs no message, and only the requirement’s owner can send it', async () => {
  const { buyer, agent, stranger, requirements, wanted, response, reply } = await answerable();
  const missing = { code: 'RESPONSE_NOT_FOUND' };
  const other = await requirements.create(buyer, WANT as never);
  for (const [who, requirementId, responseId] of [
    [agent, wanted.id, response.id],
    [stranger, wanted.id, response.id],
    [buyer, other.id, response.id],
    [buyer, wanted.id, '00000000-0000-4000-8000-000000000000'],
  ] as const) {
    await assert.rejects(requirements.reply(who, requirementId, responseId, {}), missing);
  }
  await assert.rejects(reply('you fucking idiot'), { code: 'TEXT_NOT_ALLOWED' });
  assert.deepEqual(await requirements.answers(agent), []);

  await reply('   ');
  assert.equal((await requirements.answers(agent))[0]!.message, null);
});

test('a response hidden from the buyer, or on a removed requirement, cannot be answered', async () => {
  for (const hide of [
    `update estate.requirement_responses set removed_at = now()`,
    `insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place)
     select b.user_id, r.responder_user_id, 'x', 'response' from estate.requirement_responses r
     join estate.buyer_requirements b on b.id = r.requirement_id`,
    `update estate.buyer_requirements set status = 'removed'`,
  ]) {
    const { pg, agent, requirements, reply } = await answerable();
    await pg.query(hide);
    await assert.rejects(reply(), { code: 'RESPONSE_NOT_FOUND' }, hide);
    assert.deepEqual(await requirements.answers(agent), [], hide);
  }
});

test('a block either way, or a disabled account, stops an answer and hides one already sent', async () => {
  const block = (blocker: string, blocked: string) =>
    [`insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place, post_id)
      values ($1, $2, 'x', 'board', (select id from estate.buyer_requirements limit 1))`, [blocker, blocked]] as const;
  const unreachable = { code: 'CONTACT_UNAVAILABLE', message: "This person can't be reached right now." };

  for (const [name, stop] of [
    ['the responder blocked the buyer', (buyer: string, agent: string) => block(agent, buyer)],
    ['the buyer blocked the responder', (buyer: string, agent: string) => block(buyer, agent)],
    ['the responder is disabled', (_: string, agent: string) => [`update identity.users set disabled_at = now() where id = $1`, [agent]] as const],
  ] as const) {
    const { pg, buyer, agent, reply } = await answerable();
    const [text, values] = stop(buyer, agent);
    await pg.query(text, [...values]);
    await assert.rejects(reply(), unreachable, name);
  }

  for (const [name, stop] of [
    ['the responder blocked the buyer', (buyer: string, agent: string) => block(agent, buyer)],
    ['the buyer blocked the responder', (buyer: string, agent: string) => block(buyer, agent)],
    ['the buyer is disabled', (buyer: string) => [`update identity.users set disabled_at = now() where id = $1`, [buyer]] as const],
  ] as const) {
    const { pg, buyer, agent, requirements, reply } = await answerable();
    await reply();
    const [text, values] = stop(buyer, agent);
    await pg.query(text, [...values]);
    assert.deepEqual(await requirements.answers(agent), [], name);
  }
});

test('an anonymous board block on another post does not take an answer away, so it names nobody', async () => {
  const { pg, buyer, agent, requirements, wanted, reply } = await answerable();
  await reply('Call me');
  const other = await requirements.create(buyer, { ...WANT, contactPreference: 'in_app' } as never);
  const block = (place: string, postId: string) =>
    pg.query(
      `insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place, post_id) values ($1, $2, 'x', $3, $4)`,
      [agent, buyer, place, postId],
    );

  await block('board', other.id);
  assert.equal((await requirements.answers(agent)).length, 1);

  // A block the responder could only make knowing who this is still hides it.
  await block('board_phone', other.id);
  assert.deepEqual(await requirements.answers(agent), []);
  await pg.query(`delete from blocks.user_blocks`);
  await block('board', wanted.id);
  assert.deepEqual(await requirements.answers(agent), []);
});

test('a responder blocks or reports the buyer behind an answer, closed requirement or not', async () => {
  const { pg, db, buyer, agent, owner, requirements, wanted, response, reply } = await answerable();
  const reports = new ResponseReportsRepository(db as never);
  const report = (who: string) =>
    reports.report({ code: response.id, reporterUserId: who, reason: 'abusive', note: null });
  // Nothing to block or report before the buyer has said anything.
  assert.equal(await requirements.answerer(agent, response.id), null);
  assert.equal(await report(agent), 'not_found');

  await reply('Some unkind words');
  await requirements.update(buyer, wanted.id, { status: 'closed' } as never);

  assert.deepEqual(await requirements.answerer(agent, response.id), { userId: buyer, label: 'Meera Joshi' });
  assert.equal(await requirements.answerer(owner, response.id), null);
  assert.equal(await report(owner), 'not_found');
  assert.equal(await report(agent), 'received');
  assert.equal(await report(agent), 'already_reported');
  const [open] = await reports.listOpen();
  assert.equal(open!.content, 'Buyer’s answer: Some unkind words');
  assert.match(open!.name, /^Answer to /);

  await reports.resolve({ subjectId: response.id, resolution: 'actioned', takeDownReason: 'Abusive words', resolvedBy: owner });
  // The answer's words go; the responder's own response stays.
  const { rows } = await pg.query(`select reply_message, removed_at from estate.requirement_responses`);
  assert.deepEqual(rows, [{ reply_message: null, removed_at: null }]);
});

test('when both sides are reported, each is decided on its own', async () => {
  const { pg, db, buyer, agent, owner, response, reply } = await answerable();
  const reports = new ResponseReportsRepository(db as never);
  await reply('Some unkind words');
  for (const who of [buyer, agent]) {
    await reports.report({ code: response.id, reporterUserId: who, reason: 'abusive', note: who === buyer ? 'theirs' : 'mine' });
  }
  const decide = (takeDownReason: string | null) =>
    reports.resolve({ subjectId: response.id, resolution: takeDownReason ? 'actioned' : 'dismissed', takeDownReason, resolvedBy: owner });
  const row = async () => (await pg.query(`select reply_message, removed_at from estate.requirement_responses`)).rows[0];

  // The answer first, alone: the buyer's report of the response waits its turn.
  assert.deepEqual((await reports.listOpen()).map((open) => open.note), ['mine']);
  assert.equal(await decide('Abusive words'), 1);
  assert.deepEqual(await row(), { reply_message: null, removed_at: null });

  assert.deepEqual((await reports.listOpen()).map((open) => open.note), ['theirs']);
  assert.equal(await decide(null), 1);
  assert.deepEqual(await row(), { reply_message: null, removed_at: null });
  assert.deepEqual(await reports.listOpen(), []);
});

test('erasing the buyer or the responder removes the answer', async () => {
  for (const who of ['buyer', 'agent'] as const) {
    const world = await answerable();
    await world.reply('Call me');
    await (world.db as never as { transaction: (run: (tx: never) => Promise<unknown>) => Promise<unknown> }).transaction(
      (tx) => eraseEstateAccount(tx, world[who], '+919800000701'),
    );
    assert.deepEqual((await world.pg.query('select reply_message from estate.requirement_responses')).rows, [], who);
  }
});
