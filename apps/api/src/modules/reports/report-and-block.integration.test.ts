import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { buildApp, firstValue, PHONES, seed, type Person } from '../../test-support/whole-app.js';
import { eraseEstateAccount } from '../estate/account-erasure.js';
import {
  RequirementReportsRepository,
  ResponseReportsRepository,
} from '../estate/reports/requirement-reports.repository.js';
import { RequirementsRepository } from '../estate/requirements/requirements.repository.js';
import { eraseRevealsAccount } from '../reveals/account-erasure.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RevealsRepository } from '../reveals/reveals.repository.js';

/** Reporting and blocking buyer requirements, responses and leads, over the whole app. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const NEUTRAL = 'Buyer looking in Hubballi';
const REASON = 'Abusive text that breaks the terms';
const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** What these tests read from an answer: one row, a list of them, or a page of them. */
interface Row {
  id: string;
  label: string;
  phone: string;
  status: string;
  removedReason: string | null;
  responseCount: number;
  isHidden: boolean;
  subjectType: string;
  subjectId: string;
  code: string;
  name: string;
  content: string | null;
  notes: string[];
  openReports: number;
  reasons: Record<string, number>;
  writtenBy?: { name: string | null; phone: string };
}
type Body = Row &
  Row[] & {
    items: Row[];
    total: number;
    openAbuseCount: number;
    buyerPhone: string | null;
    wasAlreadyRevealed: boolean;
  };
type Answer = { status: number; body: Body };
/** Everything but the id each request is given. */
const same = ({ status, body }: Answer) => ({ status, body: { ...body, requestId: undefined } });

/**
 * The seed gives the shape that matters: `owner` is a lister who holds `buyer`'s
 * named leads (a reveal and an enquiry) and can also see `buyer`'s anonymous
 * requirement, which `owner` has responded to.
 */
async function setup(t: TestContext, logQuery?: (query: string) => void) {
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-report-'));
  t.after(() => rm(storageDir, { recursive: true, force: true }));
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const ids = await seed(pg, storageDir);
  // The shared seed files one report of each kind; these tests count their own.
  await pg.exec(`delete from estate.requirement_reports; delete from reveals.lead_reports`);
  const app = buildApp(
    (logQuery ? drizzle(pg, { logger: { logQuery } }) : db) as never,
    storageDir,
    new NotificationsService(new NotificationsRepository()),
  );
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  const call = async (
    who: Person,
    method: string,
    path: string,
    body?: object,
  ): Promise<Answer> => {
    const response = await fetch(`http://127.0.0.1:${port}/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer token-${who}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const one = async (sql: string, params: unknown[] = []) =>
    (await firstValue(pg, sql, params)) as string;
  const userId = (who: Person) =>
    one(`select id from identity.users where full_name = $1`, [`Person ${who}`]);
  const owner = await userId('owner');
  const buyer = await userId('buyer');
  const responseId = await one(
    `select id from estate.requirement_responses where requirement_id = $1`,
    [ids.requirementId],
  );
  const enquiryId = await one(`select id from reveals.enquiries`);
  const revealId = await one(
    `select id from reveals.contact_reveals where user_id = $1 and subject_type = 'listing'`,
    [buyer],
  );

  /** A requirement of `owner`'s that `buyer` has answered: the reverse direction. */
  const reverse = async () => {
    const requirement = await one(
      `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       values ($1, 'rent', array['apartment'], 'Hubballi', 'in_app') returning id`,
      [owner],
    );
    const response = await one(
      `insert into estate.requirement_responses (requirement_id, responder_user_id, message)
       values ($1, $2, 'BUYER-ANSWERS with a flat') returning id`,
      [requirement, buyer],
    );
    return { requirement, response };
  };

  const boardIds = async () =>
    (await call('owner', 'GET', '/listings/requirements')).body.items.map(
      (item: { id: string }) => item.id,
    );
  const leads = async () => ({
    list: (await call('owner', 'GET', '/contact-reveals/received')).body,
    counts: (await call('owner', 'GET', '/contact-reveals/received/counts')).body,
  });
  /** No user id and no phone number in what a non-staff caller was sent. */
  const anonymous = async (answer: Answer) => {
    const text = JSON.stringify(answer.body);
    const people = (await pg.query<{ id: string }>(`select id from identity.users`)).rows.map(
      (row) => row.id,
    );
    assert.deepEqual(
      (text.match(UUID_IN_TEXT) ?? []).filter((id) => people.includes(id)),
      [],
      'a user id was sent',
    );
    for (const phone of Object.values(PHONES))
      assert.ok(!text.includes(phone), `a phone number was sent: ${text}`);
  };

  return {
    pg,
    db,
    ids,
    call,
    one,
    owner,
    buyer,
    responseId,
    enquiryId,
    revealId,
    reverse,
    boardIds,
    leads,
    anonymous,
  };
}

test('a board block hides only the board, with a label that names nobody', async (t) => {
  const s = await setup(t);
  const before = await s.leads();
  assert.ok(before.list.items.length >= 2, 'the lister holds the named leads');

  const blocked = await s.call('owner', 'POST', '/blocks', {
    from: 'requirement',
    ref: s.ids.requirementId,
  });
  assert.equal(blocked.status, 201);
  assert.equal(blocked.body.label, NEUTRAL);
  await s.anonymous(blocked);

  assert.deepEqual(await s.leads(), before, 'leads and counts are exactly as before');
  const list = await s.call('owner', 'GET', '/blocks');
  assert.deepEqual(
    list.body.items.map((item: { label: string }) => item.label).sort(),
    ['BLOCK-7Q', NEUTRAL].sort(),
  );
  await s.anonymous(list);

  const board = await s.boardIds();
  assert.ok(
    !board.includes(s.ids.requirementId),
    'the post left the board, although already answered',
  );
  assert.ok(board.length > 0, 'other posts stay');
  // Stops new contact everywhere.
  const reveal = await s.call('buyer', 'POST', '/contact-reveals', {
    subjectType: 'listing',
    subjectCode: 'PROP-2026-000902',
  });
  assert.equal(reveal.status, 404);
  assert.match(JSON.stringify(reveal.body), /SUBJECT_NOT_FOUND/);
  // Hidden now, so it cannot be blocked again.
  assert.equal(
    (await s.call('owner', 'POST', '/blocks', { from: 'requirement', ref: s.ids.requirementId }))
      .status,
    404,
  );

  assert.equal((await s.call('owner', 'DELETE', `/blocks/${blocked.body.id}`)).status, 204);
  assert.ok((await s.boardIds()).includes(s.ids.requirementId), 'unblocking brings it back');
});

test('a named block already in place neither hides the post nor lends it its name', async (t) => {
  const s = await setup(t);
  const named = await s.call('owner', 'POST', '/blocks', { from: 'lead', ref: s.enquiryId });
  assert.equal(named.body.label, 'Person buyer');
  assert.ok(
    (await s.boardIds()).includes(s.ids.requirementId),
    'a contact block leaves the board alone',
  );
  const before = await s.leads();

  const board = await s.call('owner', 'POST', '/blocks', {
    from: 'requirement',
    ref: s.ids.requirementId,
  });
  assert.equal(board.status, 201);
  assert.equal(board.body.label, NEUTRAL);
  assert.notEqual(board.body.id, named.body.id);
  await s.anonymous(board);
  assert.deepEqual(await s.leads(), before);
  assert.ok(!(await s.boardIds()).includes(s.ids.requirementId));
});

test('a board block leaves that person’s named response; a response block leaves the leads', async (t) => {
  const s = await setup(t);
  const { requirement, response } = await s.reverse();
  const responses = () => s.call('owner', 'GET', `/listings/requirements/${requirement}/responses`);
  const count = async () =>
    (await s.call('owner', 'GET', '/listings/requirements/mine')).body.find(
      (row: { id: string }) => row.id === requirement,
    )!.responseCount;
  const before = await s.leads();

  await s.call('owner', 'POST', '/blocks', { from: 'requirement', ref: s.ids.requirementId });
  assert.equal(
    (await responses()).body.length,
    1,
    'the board block says nothing about who answered',
  );
  assert.equal(await count(), 1);

  const blocked = await s.call('owner', 'POST', '/blocks', { from: 'response', ref: response });
  assert.equal(blocked.status, 201);
  assert.equal(blocked.body.label, 'Person B.');
  await s.anonymous(blocked);
  assert.deepEqual((await responses()).body, []);
  assert.equal(await count(), 0);
  assert.deepEqual(await s.leads(), before, 'the response block does not touch Leads');
  assert.equal(
    (await s.call('owner', 'POST', '/blocks', { from: 'response', ref: response })).body.id,
    blocked.body.id,
  );

  await s.call('owner', 'DELETE', `/blocks/${blocked.body.id}`);
  assert.equal((await responses()).body.length, 1);
  assert.equal(await count(), 1);
});

test('who may block a requirement or a response', async (t) => {
  const s = await setup(t);
  const attempt = (who: Person, from: string, ref: string) =>
    s.call(who, 'POST', '/blocks', { from, ref });

  assert.equal(
    (await attempt('stranger', 'requirement', s.ids.requirementId)).status,
    404,
    'not a board user',
  );
  const own = await attempt('buyer', 'requirement', s.ids.requirementId);
  assert.equal(own.status, 400);
  assert.match(JSON.stringify(own.body), /CANNOT_BLOCK_SELF/);
  assert.equal(
    (await attempt('owner', 'response', s.responseId)).status,
    404,
    'the responder did not receive it',
  );
  assert.equal((await attempt('stranger', 'response', s.responseId)).status, 404);
  assert.equal((await attempt('owner', 'requirement', 'not-a-uuid')).status, 404);
  assert.equal((await attempt('buyer', 'response', 'not-a-uuid')).status, 404);
});

test('each kind is reported once, by those who can see it, and reaches the staff queue', async (t) => {
  const s = await setup(t);
  const post = `/listings/requirements/${s.ids.requirementId}/reports`;
  const response = `/listings/requirement-responses/${s.responseId}/reports`;
  const lead = `/contact-reveals/received/${s.enquiryId}/reports`;
  const report = (who: Person, path: string) =>
    s.call(who, 'POST', path, { reason: 'abusive', note: '  rude  ' });

  assert.equal((await report('stranger', post)).status, 404);
  assert.equal((await report('stranger', response)).status, 404);
  assert.equal(
    (await report('owner', response)).status,
    404,
    'the responder cannot report their own',
  );
  assert.equal((await report('stranger', lead)).status, 404);
  assert.match(JSON.stringify((await report('buyer', post)).body), /CANNOT_REPORT_OWN_PAGE/);
  for (const path of ['requirements', 'requirement-responses']) {
    assert.equal((await report('owner', `/listings/${path}/nope/reports`)).status, 404);
  }
  assert.equal((await report('owner', '/contact-reveals/received/nope/reports')).status, 404);

  // Blocking first must not stop the report. In this order: once the buyer
  // blocks the lister, the post is closed to them altogether.
  for (const [who, path, from, ref] of [
    ['owner', post, 'requirement', s.ids.requirementId],
    ['buyer', response, 'response', s.responseId],
    ['owner', lead, 'lead', s.enquiryId],
    ['owner', `/contact-reveals/received/${s.revealId}/reports`, 'lead', s.revealId],
  ] as const) {
    assert.equal((await s.call(who, 'POST', '/blocks', { from, ref })).status, 201);
    const first = await report(who, path);
    assert.equal(first.status, 201, path);
    assert.deepEqual(first.body, { status: 'received' });
    await s.anonymous(first);
    assert.deepEqual((await report(who, path)).body, { status: 'already_reported' });
  }

  const queue = async (path: string) => {
    const answer = await s.call('admin', 'GET', `${path}/admin/reports`);
    // Lead rows name who wrote them, for staff; the other two carry no id or number.
    if (path !== '/contact-reveals/received') await s.anonymous(answer);
    return answer.body;
  };
  const [requirement] = await queue('/listings/requirements');
  assert.equal(requirement.subjectType, 'requirement');
  assert.equal(requirement.subjectId, s.ids.requirementId);
  assert.equal(requirement.code, s.ids.requirementId);
  assert.equal(requirement.name, 'Requirement in Hubballi');
  assert.equal(requirement.content, 'Hubballi\nSHAREPHONE-7Q');
  assert.equal(requirement.writtenBy, undefined);
  assert.deepEqual(requirement.notes, ['rude']);
  assert.equal(requirement.openReports, 1);

  const [answered] = await queue('/listings/requirement-responses');
  assert.equal(answered.subjectType, 'response');
  assert.equal(answered.name, 'Response from Person O.');
  assert.equal(answered.content, 'RESPONSE-7Q I have a matching flat');
  assert.equal(answered.writtenBy, undefined);

  const leadRows = await queue('/contact-reveals/received');
  assert.equal(leadRows.length, 2);
  const enquiry = leadRows.find((row: { subjectId: string }) => row.subjectId === s.enquiryId)!;
  assert.equal(enquiry.subjectType, 'lead');
  assert.equal(enquiry.name, 'Lead on ');
  assert.equal(enquiry.content, 'LEAD-7Q is this still available');
  assert.deepEqual(enquiry.writtenBy, { name: 'Person buyer', phone: `+91${PHONES.buyer}` });
  const reveal = leadRows.find((row: { subjectId: string }) => row.subjectId === s.revealId)!;
  assert.equal(reveal.name, 'Lead on 2 BHK');
  assert.equal(reveal.content, null);
});

test('a taken-down requirement is removed, even if closed meanwhile; the older route leaves reports open', async (t) => {
  const s = await setup(t);
  const id = s.ids.requirementId;
  const queue = async () =>
    (await s.call('admin', 'GET', '/listings/requirements/admin/reports')).body;
  await s.call('owner', 'POST', `/listings/requirements/${id}/reports`, { reason: 'abusive' });

  assert.equal(
    (await s.call('admin', 'POST', `/listings/requirements/${id}/remove`, { reason: REASON }))
      .status,
    204,
  );
  assert.equal((await queue()).length, 1, 'staff close them');

  await s.pg.query(
    `update estate.buyer_requirements set status = 'closed', removed_reason = null where id = $1`,
    [id],
  );
  const resolved = await s.call('admin', 'POST', '/listings/requirements/admin/reports/resolve', {
    subjectId: id,
    decision: 'take_down',
    reason: REASON,
  });
  assert.deepEqual(resolved.body, { reportsClosed: 1 });
  const [mine] = (await s.call('buyer', 'GET', '/listings/requirements/mine')).body;
  assert.equal(mine.status, 'removed');
  assert.equal(mine.removedReason, REASON);
  assert.deepEqual(await queue(), []);
  const { rows: told } = await s.pg.query(
    `select user_id, body, link from notifications.notifications where title = 'Your requirement was removed'`,
  );
  assert.deepEqual(told, [
    { user_id: await s.one(`select id from identity.users where full_name = 'Person buyer'`), body: REASON, link: '/properties/requirements/mine' },
  ]);
  assert.equal(
    await s.one(`select action from audit.entries where subject_type = 'requirement'`),
    'requirement.taken_down',
  );
});

test('a take-down reason that is too short is refused with the length it needs', async (t) => {
  const s = await setup(t);
  const id = s.ids.requirementId;
  await s.call('owner', 'POST', `/listings/requirements/${id}/reports`, { reason: 'abusive' });
  const refused = await s.call('admin', 'POST', '/listings/requirements/admin/reports/resolve', {
    subjectId: id,
    decision: 'take_down',
    reason: 'short',
  });
  assert.equal(refused.status, 400);
  assert.match((refused.body as unknown as { detail: string }).detail, /at least 10 characters/);
});

test('a taken-down response is hidden, leaves the count, and cannot be posted again', async (t) => {
  const s = await setup(t);
  await s.call('buyer', 'POST', `/listings/requirement-responses/${s.responseId}/reports`, {
    reason: 'abusive',
  });
  const resolved = await s.call(
    'admin',
    'POST',
    '/listings/requirement-responses/admin/reports/resolve',
    {
      subjectId: s.responseId,
      decision: 'take_down',
      reason: REASON,
    },
  );
  assert.deepEqual(resolved.body, { reportsClosed: 1 });

  assert.deepEqual(
    (await s.call('buyer', 'GET', `/listings/requirements/${s.ids.requirementId}/responses`)).body,
    [],
  );
  assert.equal(
    (await s.call('buyer', 'GET', '/listings/requirements/mine')).body[0].responseCount,
    0,
  );
  const again = await s.call(
    'owner',
    'POST',
    `/listings/requirements/${s.ids.requirementId}/responses`,
    {
      message: 'Posting it again',
    },
  );
  assert.equal(again.status, 409);
  assert.match(JSON.stringify(again.body), /ALREADY_RESPONDED/);
  // Removed, so there is nothing left to report or block.
  assert.equal(
    (await s.call('buyer', 'POST', '/blocks', { from: 'response', ref: s.responseId })).status,
    404,
  );
  assert.equal(
    (
      await s.call('buyer', 'POST', `/listings/requirement-responses/${s.responseId}/reports`, {
        reason: 'abusive',
      })
    ).status,
    404,
  );
});

test('a lead cannot be taken down, and nothing is written when asked', async (t) => {
  const s = await setup(t);
  await s.call('owner', 'POST', `/contact-reveals/received/${s.enquiryId}/reports`, {
    reason: 'abusive',
  });
  const resolve = (decision: string) =>
    s.call('admin', 'POST', '/contact-reveals/received/admin/reports/resolve', {
      subjectId: s.enquiryId,
      decision,
      reason: REASON,
    });

  const refused = await resolve('take_down');
  assert.equal(refused.status, 400);
  assert.equal(
    await s.one(`select count(*)::text from reveals.lead_reports where resolved_at is null`),
    '1',
  );
  assert.equal(
    await s.one(`select count(*)::text from audit.entries where subject_type = 'lead'`),
    '0',
  );

  assert.deepEqual((await resolve('actioned')).body, { reportsClosed: 1 });
  assert.equal(
    await s.one(`select action from audit.entries where subject_type = 'lead'`),
    'lead.reports_actioned',
  );
  assert.equal((await resolve('dismiss')).status, 404);
});

test('deleting an account removes its reports and the reports about what it wrote', async (t) => {
  const s = await setup(t);
  const { requirement, response } = await s.reverse();
  const report = (who: Person, path: string) => s.call(who, 'POST', path, { reason: 'abusive' });
  // Made by the buyer.
  await report('buyer', `/listings/requirement-responses/${s.responseId}/reports`);
  // About the buyer: their post, their response, and both of their leads.
  await report('owner', `/listings/requirements/${s.ids.requirementId}/reports`);
  await report('owner', `/listings/requirement-responses/${response}/reports`);
  await report('owner', `/contact-reveals/received/${s.enquiryId}/reports`);
  await report('owner', `/contact-reveals/received/${s.revealId}/reports`);
  const left = async () =>
    s.one(
      `select ((select count(*) from estate.requirement_reports) + (select count(*) from reveals.lead_reports))::text`,
    );
  assert.equal(await left(), '5');

  await s.db.transaction(async (tx) => {
    await eraseRevealsAccount(tx as never, s.buyer, `+91${PHONES.buyer}`);
    await eraseEstateAccount(tx as never, s.buyer, `+91${PHONES.buyer}`);
  });
  assert.equal(await left(), '0');
  assert.ok(requirement);
});

test('a listing can be reported as fake or abusive', async (t) => {
  const s = await setup(t);
  for (const [who, reason] of [
    ['stranger', 'not_genuine'],
    ['quiet', 'abusive'],
  ] as const) {
    assert.equal(
      (await s.call(who, 'POST', '/listings/PROP-2026-000901/reports', { reason })).status,
      201,
    );
  }
  const [row] = (await s.call('admin', 'GET', '/listings/admin/reports')).body;
  assert.deepEqual(row.reasons, {
    listed_by_broker: 0,
    sold_or_rented: 0,
    wrong_info: 1,
    not_genuine: 1,
    abusive: 1,
  });
  assert.equal(row.isHidden, true, 'three people hide it, as before');
});

test('each queue takes the same number of queries for 1 report as for many', async (t) => {
  let statements = 0;
  const s = await setup(t, () => void (statements += 1));
  const queues = [
    '/listings/requirements',
    '/listings/requirement-responses',
    '/contact-reveals/received',
  ];
  const measure = async () => {
    const counts: number[] = [];
    for (const path of queues) {
      statements = 0;
      assert.equal((await s.call('admin', 'GET', `${path}/admin/reports`)).status, 200);
      counts.push(statements);
    }
    return counts;
  };
  const file = async () => {
    const { requirement, response } = await s.reverse();
    await s.call('buyer', 'POST', `/listings/requirement-responses/${s.responseId}/reports`, {
      reason: 'abusive',
    });
    await s.call('owner', 'POST', `/listings/requirements/${s.ids.requirementId}/reports`, {
      reason: 'abusive',
    });
    await s.call('owner', 'POST', `/contact-reveals/received/${s.enquiryId}/reports`, {
      reason: 'abusive',
    });
    await s.pg.query(
      `insert into estate.requirement_reports (requirement_id, reporter_user_id, reason) values ($1, $2, 'abusive')`,
      [requirement, s.buyer],
    );
    await s.pg.query(
      `insert into estate.requirement_reports (response_id, reporter_user_id, reason) values ($1, $2, 'abusive')`,
      [response, s.owner],
    );
  };
  await file();
  const few = await measure();
  for (let i = 0; i < 5; i += 1) await file();
  await s.call('owner', 'POST', `/contact-reveals/received/${s.revealId}/reports`, {
    reason: 'abusive',
  });
  assert.deepEqual(await measure(), few);
});

test('a response block leaves that person’s anonymous post on the board', async (t) => {
  const s = await setup(t);
  const { response } = await s.reverse();
  assert.equal(
    (await s.call('owner', 'POST', '/blocks', { from: 'response', ref: response })).status,
    201,
  );
  assert.ok((await s.boardIds()).includes(s.ids.requirementId));
});

test('deleting an account removes the lead reports it made', async (t) => {
  const s = await setup(t);
  await s.call('owner', 'POST', `/contact-reveals/received/${s.enquiryId}/reports`, {
    reason: 'abusive',
  });
  await s.db.transaction((tx) => eraseRevealsAccount(tx as never, s.owner, `+91${PHONES.owner}`));
  assert.equal(await s.one(`select count(*)::text from reveals.lead_reports`), '0');
  assert.equal(await s.one(`select count(*)::text from reveals.enquiries`), '1');
});

test('a board block hides only posts that share the number the same way as the one blocked', async (t) => {
  const s = await setup(t);
  // The buyer's seeded post shows their number to those who answered; these two never do.
  const inAppPost = async () =>
    s.one(
      `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       values ($1, 'rent', array['apartment'], 'Hubballi', 'in_app') returning id`,
      [s.buyer],
    );
  const numbered = s.ids.requirementId;
  const first = await inAppPost();
  const second = await inAppPost();
  const before = await s.leads();
  const block = (ref: string) => s.call('owner', 'POST', '/blocks', { from: 'requirement', ref });
  const shown = async () => {
    const board = await s.boardIds();
    return [numbered, first, second].map((id) => board.includes(id));
  };

  const anonymousBlock = await block(first);
  assert.equal(anonymousBlock.status, 201);
  assert.deepEqual(await shown(), [true, false, false], 'the numbered post stays');

  await s.call('owner', 'DELETE', `/blocks/${anonymousBlock.body.id}`);
  const numberedBlock = await block(numbered);
  assert.equal(numberedBlock.status, 201);
  assert.deepEqual(await shown(), [false, true, true], 'the in-app posts stay');

  const again = await block(first);
  assert.notEqual(again.body.id, numberedBlock.body.id);
  assert.deepEqual([again.body.label, numberedBlock.body.label], [NEUTRAL, NEUTRAL]);
  await s.anonymous(again);
  assert.deepEqual(await shown(), [false, false, false]);
  assert.deepEqual(await s.leads(), before);
});

/** A block row as the app writes it, from `owner` against `buyer`. */
const blockBuyer = (s: Awaited<ReturnType<typeof setup>>, place: string) =>
  s.pg.query(
    `insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place) values ($1, $2, 'x', $3)`,
    [s.owner, s.buyer, place],
  );

const PLACES = ['board', 'board_phone', 'response'];

test('a board or response block leaves a number already revealed exactly as it was', async (t) => {
  const s = await setup(t);
  const reveal = (subjectCode: string) =>
    s.call('buyer', 'POST', '/contact-reveals', { subjectType: 'listing', subjectCode });
  // The seed has the buyer holding 901 already; 902 is the same owner's, not yet asked for.
  const before = await reveal('PROP-2026-000901');
  assert.equal(before.body.wasAlreadyRevealed, true);
  const unknown = await reveal('PROP-2026-999999');
  assert.equal(unknown.status, 404);

  for (const place of PLACES) {
    await s.pg.query(`delete from blocks.user_blocks`);
    await blockBuyer(s, place);
    assert.deepEqual(same(await reveal('PROP-2026-000901')), same(before), place);
    const refused = await reveal('PROP-2026-000902');
    assert.deepEqual(same(refused), same(unknown), place);
  }

  // A contact block beside one of them wins, and behaves as before.
  await blockBuyer(s, 'contact');
  for (const code of ['PROP-2026-000901', 'PROP-2026-000902']) {
    const answer = await reveal(code);
    assert.equal(answer.status, 404);
    assert.match(JSON.stringify(answer.body), /CONTACT_UNAVAILABLE/);
  }
});

test('a board or response block leaves an enquiry already sent answering as it did', async (t) => {
  const s = await setup(t);
  const enquire = (who: Person, subjectCode: string) =>
    s.call(who, 'POST', '/contact-reveals/enquiries', {
      subjectType: 'project',
      subjectCode,
      message: 'Is a high floor still available?',
    });
  const blockByBuilder = async (who: Person, place: string) =>
    s.pg.query(
      `insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label, place) values ($1, $2, 'x', $3)`,
      [
        await s.one(`select id from identity.users where full_name = 'Person builder'`),
        await s.one(`select id from identity.users where full_name = $1`, [`Person ${who}`]),
        place,
      ],
    );
  assert.equal((await enquire('quiet', 'PRJ-2026-000901')).status, 201);
  const repeat = await enquire('quiet', 'PRJ-2026-000901');
  assert.equal(repeat.status, 409);
  const unknown = await enquire('stranger', 'PRJ-2026-999999');

  await blockByBuilder('quiet', 'response');
  await blockByBuilder('stranger', 'board');
  assert.deepEqual(same(await enquire('quiet', 'PRJ-2026-000901')), same(repeat));
  const refused = await enquire('stranger', 'PRJ-2026-000901');
  assert.deepEqual(same(refused), same(unknown));
  assert.equal(await s.one(`select count(*)::text from reveals.enquiries`), '2');

  await blockByBuilder('quiet', 'contact');
  assert.match(
    JSON.stringify((await enquire('quiet', 'PRJ-2026-000901')).body),
    /CONTACT_UNAVAILABLE/,
  );
});

test('staff see the text as it was reported, whatever the author changes it to', async (t) => {
  const s = await setup(t);
  const id = s.ids.requirementId;
  const patch = async (change: object) =>
    assert.equal(
      (await s.call('buyer', 'PATCH', `/listings/requirements/${id}`, change)).status,
      200,
    );
  const report = async (who: Person) =>
    assert.equal(
      (await s.call(who, 'POST', `/listings/requirements/${id}/reports`, { reason: 'abusive' }))
        .status,
      201,
    );
  const content = async () =>
    (await s.call('admin', 'GET', '/listings/requirements/admin/reports')).body[0].content;

  await patch({ localities: ['Rude place', 'Vidyanagar'], note: 'Rude words' });
  await report('owner');
  const first = 'Rude place, Vidyanagar, Hubballi\nRude words';
  await patch({ localities: [], note: 'Nice flat please', city: 'Dharwad' });
  assert.equal(await content(), first);

  // A second person saw the new words; the same words are not shown twice.
  await s.pg.query(
    `insert into estate.requirement_reports (requirement_id, reporter_user_id, reason, content)
     values ($1, $2, 'abusive', $3), ($1, $4, 'abusive', 'Dharwad')`,
    [
      id,
      s.buyer,
      first,
      await s.one(`select id from identity.users where full_name = 'Person admin'`),
    ],
  );
  assert.equal(await content(), `${first}\n\nDharwad`);
});

test('a reported response keeps its message, and a report with no text shows none', async (t) => {
  const s = await setup(t);
  await s.call('buyer', 'POST', `/listings/requirement-responses/${s.responseId}/reports`, {
    reason: 'abusive',
  });
  await s.pg.query(
    `update estate.requirement_responses set message = 'Changed later' where id = $1`,
    [s.responseId],
  );
  const queue = async () =>
    (await s.call('admin', 'GET', '/listings/requirement-responses/admin/reports')).body;
  assert.equal((await queue())[0].content, 'RESPONSE-7Q I have a matching flat');
  await s.pg.query(`update estate.requirement_reports set content = null`);
  assert.equal((await queue())[0].content, null);
});

test('losing an anonymous post never takes along one whose number the lister was given', async (t) => {
  const s = await setup(t);
  const post = async (preference: string) =>
    s.one(
      `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       values ($1, 'rent', array['apartment'], 'Hubballi', $2) returning id`,
      [s.buyer, preference],
    );
  const known = await post('share_phone');
  const anonymous = await post('in_app');
  const given = await s.call('owner', 'POST', `/listings/requirements/${known}/responses`, {
    message: 'I have a flat for you',
  });
  assert.equal(given.body.buyerPhone, `+91${PHONES.buyer}`);
  assert.equal(
    (
      await s.call('buyer', 'PATCH', `/listings/requirements/${known}`, {
        contactPreference: 'in_app',
      })
    ).status,
    200,
  );

  await s.call('owner', 'POST', '/blocks', { from: 'requirement', ref: anonymous });
  const board = await s.boardIds();
  assert.deepEqual(
    [known, anonymous].map((id) => board.includes(id)),
    [true, false],
  );
});

test('blocking a post whose number can still be asked for leaves the in-app ones', async (t) => {
  const s = await setup(t);
  // Otherwise: block it, see which in-app posts go too, unblock, respond, and hold their number.
  const post = async (preference: string) =>
    s.one(
      `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       values ($1, 'rent', array['apartment'], 'Hubballi', $2) returning id`,
      [s.buyer, preference],
    );
  const unanswered = await post('share_phone');
  const anonymous = await post('in_app');
  await s.call('owner', 'POST', '/blocks', { from: 'requirement', ref: unanswered });
  const board = await s.boardIds();
  assert.deepEqual(
    [unanswered, anonymous].map((id) => board.includes(id)),
    [false, true],
  );
});

test('a blocked post stays off the board when its author changes how to be contacted', async (t) => {
  const s = await setup(t);
  const id = s.ids.requirementId;
  const prefer = async (contactPreference: string) =>
    assert.equal(
      (await s.call('buyer', 'PATCH', `/listings/requirements/${id}`, { contactPreference }))
        .status,
      200,
    );
  await prefer('in_app');
  const blocked = await s.call('owner', 'POST', '/blocks', { from: 'requirement', ref: id });
  assert.equal(blocked.status, 201);
  await s.anonymous(blocked);
  assert.ok(!JSON.stringify(blocked.body).includes(id));

  for (const preference of ['share_phone', 'in_app']) {
    await prefer(preference);
    assert.ok(!(await s.boardIds()).includes(id), preference);
  }
  await s.call('owner', 'DELETE', `/blocks/${blocked.body.id}`);
  assert.ok((await s.boardIds()).includes(id));
});

test('a lister’s own requirement is not on the board they browse', async (t) => {
  const s = await setup(t);
  const total = async () =>
    (await s.call('owner', 'GET', '/listings/requirements')).body.total as number;
  const before = await total();
  const { requirement } = await s.reverse();
  assert.ok(!(await s.boardIds()).includes(requirement));
  assert.equal(await total(), before);
});

test('the admin badge counts open reports on requirements, responses and leads', async (t) => {
  const s = await setup(t);
  const open = async () =>
    (await s.call('admin', 'GET', '/admin/overview')).body.openAbuseCount as number;
  const before = await open();
  const counts: number[] = [];
  for (const [who, path] of [
    ['owner', `/listings/requirements/${s.ids.requirementId}/reports`],
    ['buyer', `/listings/requirement-responses/${s.responseId}/reports`],
    ['owner', `/contact-reveals/received/${s.enquiryId}/reports`],
  ] as const) {
    assert.equal((await s.call(who, 'POST', path, { reason: 'abusive' })).status, 201);
    counts.push((await open()) - before);
  }
  assert.deepEqual(counts, [1, 2, 3]);
});

test('a phone number is found in Users however it is spaced', async (t) => {
  const s = await setup(t);
  const { buyer: phone } = PHONES;
  for (const query of [
    `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`,
    `${phone.slice(0, 5)}-${phone.slice(5)}`,
    'Person buyer',
  ]) {
    const found = await s.call('admin', 'GET', `/admin/users?q=${encodeURIComponent(query)}`);
    assert.equal(found.status, 200);
    assert.deepEqual(
      found.body.map((user: { phone: string }) => user.phone),
      [`+91${phone}`],
      query,
    );
  }
});

test('a report from an account deleted meanwhile is not kept, nor one on something just deleted', async (t) => {
  const s = await setup(t);
  const report = { reason: 'abusive' as const, note: 'my private words' };
  const posts = new RequirementReportsRepository(s.db as never);
  const responses = new ResponseReportsRepository(s.db as never);
  const leads = new RevealsRepository(s.db as never);
  const lead = (kind: 'reveal' | 'enquiry', leadId: string) =>
    leads.insertLeadReport({ ...report, leadId, kind, reporterUserId: s.owner });
  const kept = () =>
    s.one(
      `select ((select count(*) from estate.requirement_reports) + (select count(*) from reveals.lead_reports))::text`,
    );

  // Someone else's withdrawn reveal is no longer anyone's lead.
  await s.pg.query(`update reveals.contact_reveals set shared_with_owner = false where id = $1`, [
    s.revealId,
  ]);
  assert.equal(await lead('reveal', s.revealId), 'not_found');

  await s.pg.query(`update identity.users set disabled_at = now() where id = any($1)`, [
    [s.owner, s.buyer],
  ]);
  assert.equal(
    await posts.report({ ...report, code: s.ids.requirementId, reporterUserId: s.owner }),
    'not_found',
  );
  assert.equal(
    await responses.report({ ...report, code: s.responseId, reporterUserId: s.buyer }),
    'not_found',
  );
  assert.equal(await lead('enquiry', s.enquiryId), 'not_found');
  assert.equal(await kept(), '0');
});

test('nobody can respond to a buyer whose account is gone', async (t) => {
  const s = await setup(t);
  await s.pg.query(`delete from estate.requirement_responses`);
  await s.pg.query(`update identity.users set disabled_at = now() where id = $1`, [s.buyer]);
  let isTold = false;
  assert.deepEqual(
    await new RequirementsRepository(s.db as never).respond(
      {
        requirementId: s.ids.requirementId,
        responderUserId: s.owner,
        listingId: null,
        message: 'Hello',
      },
      async () => (isTold = true),
    ),
    { outcome: 'gone' },
  );
  assert.equal(isTold, false);
});
