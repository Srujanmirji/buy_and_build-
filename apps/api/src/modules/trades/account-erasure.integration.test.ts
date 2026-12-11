import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { eraseTradesAccount } from './account-erasure.js';
import { ServicesRepository } from './work/services.repository.js';
import { ServicesService } from './work/services.service.js';

/**
 * Deleting an account closes the service work it leaves behind, so nobody
 * quotes for a person who has gone or turns up at an address for them.
 * The eraser is called directly: through AccountDeletionService a second
 * run returns early and would prove nothing about running twice.
 */
const migrationsFolder = fileURLToPath(new URL('../../../db/migrations', import.meta.url));
const track = closeAfterEach();
const DAY = 86_400_000;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [customer, owner, other, otherOwner] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values
        ('+919800009101'),('+919800009102'),('+919800009103'),('+919800009104') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string, string];
  const phones = new Map([
    [customer, '+919800009101'],
    [owner, '+919800009102'],
    [other, '+919800009103'],
    [otherOwner, '+919800009104'],
  ]);
  /** The number the account had, as identity passes it to the erasers. */
  const phone = (userId: string) => phones.get(userId)!;
  const addProvider = async (code: string, userId: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status)
         values ($1,$2,'Local repairs','plumbers','Hubballi','Vidyanagar','published') returning id`,
        [code, userId],
      )
    ).rows[0]!.id;
  const provider = await addProvider('SRV-ERASE', owner);
  const otherProvider = await addProvider('SRV-OTHER', otherOwner);

  const notifier = new NotificationsService(new NotificationsRepository());
  const service = new ServicesService(new ServicesRepository(db as never), notifier);

  const ask = (userId: string, codes: string[]) =>
    service.request(userId, {
      serviceId: 'plumbers',
      providerCodes: codes,
      brief: 'Fix a leaking kitchen tap',
      pincode: '580021',
      address: 'House 12, Vidyanagar',
    });
  const quote = (userId: string, requestId: string, providerId: string) =>
    service.quote(userId, requestId, {
      providerId,
      pricePaise: 50_000,
      scope: 'Repair tap',
      exclusions: 'New tap',
      materials: 'Customer supplies',
      expiresAt: new Date(Date.now() + DAY).toISOString(),
    });
  const offering = await service.offering(owner, {
    providerId: provider,
    serviceId: 'plumbers',
    title: 'Tap inspection',
    pricePaise: 15_000,
    unit: 'visit',
    inclusions: 'Inspect and diagnose the tap',
    pincodes: ['580021'],
  });
  let days = 0;
  /** A package booking: it holds one place in its own slot. */
  const book = async (userId: string) => {
    days += 2;
    const slot = await service.slot(owner, offering.id, {
      startsAt: new Date(Date.now() + days * DAY).toISOString(),
      endsAt: new Date(Date.now() + days * DAY + 3_600_000).toISOString(),
      capacity: 1,
    });
    const job = await service.book(userId, {
      offeringId: offering.id,
      slotId: slot.id,
      quantity: 1,
      pincode: '580021',
      address: 'House 12, Vidyanagar',
      idempotencyKey: crypto.randomUUID(),
    });
    return { job: job.id, slot: slot.id };
  };

  const setJob = (id: string, status: string) =>
    pg.query(`update trades.service_jobs set status = $2 where id = $1`, [id, status]);
  const row = async (table: string, id: string) =>
    (await pg.query<{ status: string }>(`select status from trades.${table} where id = $1`, [id]))
      .rows[0]!.status;
  const reserved = async (slotId: string) =>
    (
      await pg.query<{ reserved: number }>(
        `select reserved from trades.service_slots where id = $1`,
        [slotId],
      )
    ).rows[0]!.reserved;
  /** Only the erasure's own notifications: the service sends its own on every action. */
  const erasureNotices = async () =>
    (
      await pg.query<{ user_id: string }>(
        `select user_id from notifications.notifications where dedupe_key like 'account-erased:%' order by user_id`,
      )
    ).rows.map((r) => r.user_id);
  const notificationCount = async () =>
    (await pg.query<{ n: number }>(`select count(*)::int as n from notifications.notifications`))
      .rows[0]!.n;

  return {
    pg,
    db,
    phone,
    notifier,
    service,
    customer,
    owner,
    other,
    otherOwner,
    provider,
    otherProvider,
    ask,
    quote,
    book,
    setJob,
    row,
    reserved,
    erasureNotices,
    notificationCount,
  };
}

test('an erased customer: open request and offered quote are withdrawn, unfinished jobs cancelled, slots freed, provider told once', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  const replaced = await x.quote(x.owner, request.id, x.provider);
  const quote = await x.quote(x.owner, request.id, x.provider);
  const scheduled = await x.book(x.customer);
  const disputed = await x.book(x.customer);
  const started = await x.book(x.customer);
  const done = await x.book(x.customer);
  await x.setJob(scheduled.job, 'scheduled');
  await x.setJob(disputed.job, 'disputed');
  await x.setJob(started.job, 'in_progress');
  await x.setJob(done.job, 'completed');

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.equal(await x.row('service_requests', request.id), 'withdrawn');
  assert.equal(await x.row('service_quotes', quote.id), 'withdrawn');
  assert.equal(
    await x.row('service_quotes', replaced.id),
    'superseded',
    'only offered quotes change',
  );
  for (const job of [scheduled, disputed, started]) {
    assert.equal(await x.row('service_jobs', job.job), 'cancelled');
    assert.equal(await x.reserved(job.slot), 0);
  }
  assert.equal(await x.row('service_jobs', done.job), 'completed');
  assert.equal(await x.reserved(done.slot), 1, 'a finished job keeps its place');
  assert.deepEqual(
    await x.erasureNotices(),
    [x.owner],
    'one notice, however much work they shared',
  );

  // The invited business quoted twice above; on the closed request it can't.
  await assert.rejects(x.quote(x.owner, request.id, x.provider));
  await assert.rejects(
    x.service.acceptQuote(x.customer, quote.id, crypto.randomUUID()),
    /no longer available/,
  );
});

test('a job with no slot is cancelled without touching any slot count', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  const quote = await x.quote(x.owner, request.id, x.provider);
  const job = await x.service.acceptQuote(x.customer, quote.id, crypto.randomUUID());
  const booked = await x.book(x.other);

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.equal(await x.row('service_jobs', job.id), 'cancelled');
  assert.equal(
    await x.row('service_requests', request.id),
    'accepted',
    'only open requests are withdrawn',
  );
  assert.equal(
    await x.row('service_quotes', quote.id),
    'accepted',
    'the record of what was agreed stays',
  );
  assert.equal(await x.reserved(booked.slot), 1, "someone else's booking is untouched");
  assert.equal(await x.row('service_jobs', booked.job), 'requested');
});

test('an erased provider: their customers’ jobs are cancelled, their quotes withdrawn, the requests stay open, each customer told once', async () => {
  const x = await setup();
  const shared = await x.ask(x.other, ['SRV-ERASE', 'SRV-OTHER']);
  const quote = await x.quote(x.owner, shared.id, x.provider);
  const rival = await x.quote(x.otherOwner, shared.id, x.otherProvider);
  const first = await x.book(x.customer);
  const second = await x.book(x.customer);
  const elsewhere = await x.book(x.other);
  const agreed = await x.ask(x.customer, ['SRV-ERASE']);
  const accepted = await x.quote(x.owner, agreed.id, x.provider);
  const hired = await x.service.acceptQuote(x.customer, accepted.id, crypto.randomUUID());

  await eraseTradesAccount(x.db as never, x.owner, x.phone(x.owner), x.notifier);

  assert.equal(await x.row('service_jobs', hired.id), 'cancelled');
  assert.equal(await x.row('providers', x.provider), 'archived', 'the business comes down');
  assert.equal(
    await x.row('service_quotes', accepted.id),
    'accepted',
    'only offered quotes are withdrawn',
  );

  assert.equal(await x.row('service_quotes', quote.id), 'withdrawn');
  assert.equal(
    await x.row('service_quotes', rival.id),
    'offered',
    "another provider's quote stands",
  );
  assert.equal(await x.row('service_requests', shared.id), 'open', 'others can still quote');
  for (const job of [first, second, elsewhere]) {
    assert.equal(await x.row('service_jobs', job.job), 'cancelled');
    assert.equal(await x.reserved(job.slot), 0);
  }
  assert.deepEqual(await x.erasureNotices(), [x.customer, x.other].sort());
  // The customer can still take the quote that is left.
  await x.service.acceptQuote(x.other, rival.id, crypto.randomUUID());
});

test('running it twice changes nothing more', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  await x.quote(x.owner, request.id, x.provider);
  const booked = await x.book(x.customer);

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);
  const notices = await x.notificationCount();
  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.equal(await x.notificationCount(), notices);
  assert.equal(await x.reserved(booked.slot), 0);
});

test('the post-restore script’s silent notifier closes the same work and notifies nobody', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  await x.quote(x.owner, request.id, x.provider);
  const booked = await x.book(x.customer);
  const notices = await x.notificationCount();

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), {
    record: async () => null,
  });

  assert.equal(await x.row('service_requests', request.id), 'withdrawn');
  assert.equal(await x.row('service_jobs', booked.job), 'cancelled');
  assert.equal(await x.notificationCount(), notices);
});

test('the erased person is never notified about their own work', async () => {
  const x = await setup();
  const own = await x.book(x.customer);
  // The owner booked their own package: they are both sides of this job.
  await x.pg.query(`update trades.service_jobs set customer_id = $1 where id = $2`, [
    x.owner,
    own.job,
  ]);

  await eraseTradesAccount(x.db as never, x.owner, x.phone(x.owner), x.notifier);

  assert.equal(await x.row('service_jobs', own.job), 'cancelled');
  assert.equal(await x.reserved(own.slot), 0, 'released once, not once per side');
  assert.deepEqual(await x.erasureNotices(), []);
});

test('if closed work comes back, say from a backup, erasing again still tells each person only once', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  await x.quote(x.owner, request.id, x.provider);
  const booked = await x.book(x.customer);
  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  await x.pg.query(`update trades.service_requests set status = 'open' where id = $1`, [
    request.id,
  ]);
  await x.setJob(booked.job, 'scheduled');
  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.equal(await x.row('service_jobs', booked.job), 'cancelled');
  assert.deepEqual(await x.erasureNotices(), [x.owner]);
});

test('a business invited to a withdrawn request is told, even before it quoted', async () => {
  const x = await setup();
  const request = await x.ask(x.customer, ['SRV-ERASE', 'SRV-OTHER']);
  await x.quote(x.owner, request.id, x.provider);

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.equal(await x.row('service_requests', request.id), 'withdrawn');
  assert.deepEqual(await x.erasureNotices(), [x.owner, x.otherOwner].sort());
});

/** One of everything a customer leaves in services, on one request and one finished job. */
async function servicesHistory(x: Awaited<ReturnType<typeof setup>>) {
  const request = await x.ask(x.customer, ['SRV-ERASE']);
  const booked = await x.book(x.customer);
  await x.setJob(booked.job, 'completed');
  await x.pg.query(
    `update trades.service_jobs
     set scope = 'Video consultation · 1 session' || chr(10) || 'One hour' || chr(10) || 'Mode: video'
       || chr(10) || 'Notes: my back hurts' || chr(10) || 'since March',
       pending_scope = 'Extra visit for the back'
     where id = $1`,
    [booked.job],
  );
  const providerJob = await x.book(x.other);
  await x.pg.query(
    `update trades.service_jobs set pending_scope = 'Bring a ladder' where id = $1`,
    [providerJob.job],
  );
  const sql = (statement: string, params: unknown[]) => x.pg.query(statement, params);
  await sql(
    `insert into trades.service_reviews (job_id, rating, body) values ($1, 4, 'Came on time, fixed it')`,
    [booked.job],
  );
  await sql(
    `insert into trades.service_events (job_id, actor_id, action, detail) values
       ($1, $2, 'dispute', 'They broke my sink'), ($1, $3, 'note', 'Customer was not home')`,
    [booked.job, x.customer, x.owner],
  );
  await sql(
    `insert into trades.service_messages (request_id, provider_id, sender_id, body) values
       ($1, $2, $3, 'Can you come Tuesday?'), ($1, $2, $4, 'Yes, at 10')`,
    [request.id, x.provider, x.customer, x.owner],
  );
  await sql(
    `insert into trades.service_job_messages (job_id, sender_id, body) values ($1, $2, 'Gate code 4411'), ($1, $3, 'On my way')`,
    [booked.job, x.customer, x.owner],
  );
  await sql(
    `insert into trades.service_job_meetings (job_id, meeting_url) values ($1, 'https://meet.example/abc')`,
    [booked.job],
  );
  await sql(
    `insert into trades.service_attachments (request_id, storage_key, file_name) values
       ($1, 'service_requests/a.jpg', 'kitchen.jpg'), ($1, 'service_requests/b.pdf', 'quote.pdf')`,
    [request.id],
  );
  await sql(
    `insert into trades.provider_enquiries (name, phone, email) values
       ('Asha', '9800009101', 'asha@example.com'), ('Ravi', '9800009199', 'ravi@example.com')`,
    [],
  );
  return { request, booked, providerJob };
}

test('erasing a customer blanks what they wrote, keeps the star rating, and returns their files', async () => {
  const x = await setup();
  const h = await servicesHistory(x);
  // A message of theirs in a thread that is neither their request nor their business.
  const elsewhere = await x.ask(x.other, ['SRV-OTHER']);
  await x.pg.query(
    `insert into trades.service_messages (request_id, provider_id, sender_id, body) values ($1, $2, $3, 'Asha here')`,
    [elsewhere.id, x.otherProvider, x.customer],
  );

  const keys = await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  assert.deepEqual([...keys].sort(), ['service_requests/a.jpg', 'service_requests/b.pdf']);
  const one = async <T>(statement: string, params: unknown[]) =>
    (await x.pg.query<T>(statement, params)).rows[0]!;
  assert.deepEqual(
    await one(`select brief, address from trades.service_requests where id = $1`, [h.request.id]),
    { brief: '', address: '' },
  );
  const job = await one<{ address: string; scope: string; pending_scope: string | null }>(
    `select address, scope, pending_scope from trades.service_jobs where id = $1`,
    [h.booked.job],
  );
  assert.equal(job.address, '');
  assert.equal(
    job.scope,
    'Video consultation · 1 session\nOne hour\nMode: video',
    'the mode stays, the notes go',
  );
  assert.equal(job.pending_scope, null);
  assert.deepEqual(
    await one(`select rating, body from trades.service_reviews where job_id = $1`, [h.booked.job]),
    {
      rating: 4,
      body: '',
    },
  );
  const details = (
    await x.pg.query<{ actor_id: string; detail: string }>(
      `select actor_id, detail from trades.service_events where job_id = $1 and action in ('dispute', 'note')`,
      [h.booked.job],
    )
  ).rows;
  assert.equal(details.find((e) => e.actor_id === x.customer)!.detail, '');
  assert.equal(
    details.find((e) => e.actor_id === x.owner)!.detail,
    'Customer was not home',
    "the business's own note stays",
  );

  const count = async (table: string) =>
    (await one<{ n: number }>(`select count(*)::int as n from trades.${table}`, [])).n;
  assert.equal(await count('service_messages'), 0, "the business's replies go with the thread");
  assert.equal(await count('service_job_messages'), 0);
  assert.equal(await count('service_job_meetings'), 0);
  assert.equal(await count('service_attachments'), 0);
  const enquiries = (
    await x.pg.query<{ phone: string }>(`select phone from trades.provider_enquiries`)
  ).rows;
  assert.deepEqual(
    enquiries.map((e) => e.phone),
    ['9800009199'],
    'matched without the +91',
  );

  // Someone else's job keeps its text.
  assert.equal(
    (
      await one<{ pending_scope: string }>(
        `select pending_scope from trades.service_jobs where id = $1`,
        [h.providerJob.job],
      )
    ).pending_scope,
    'Bring a ladder',
  );

  assert.deepEqual(
    await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier),
    [],
    'nothing left to remove the second time',
  );
});

test('erasing a business owner removes the threads and job messages of their businesses', async () => {
  const x = await setup();
  const h = await servicesHistory(x);

  await eraseTradesAccount(x.db as never, x.owner, x.phone(x.owner), x.notifier);

  const count = async (table: string) =>
    (await x.pg.query<{ n: number }>(`select count(*)::int as n from trades.${table}`)).rows[0]!.n;
  assert.equal(await count('service_messages'), 0);
  assert.equal(await count('service_job_messages'), 0);
  assert.equal(await count('service_job_meetings'), 0);
  const pending = (
    await x.pg.query<{ pending_scope: string | null }>(
      `select pending_scope from trades.service_jobs where id = $1`,
      [h.providerJob.job],
    )
  ).rows[0]!.pending_scope;
  assert.equal(pending, null, 'a change the business proposed is its own text');
  const brief = (
    await x.pg.query<{ brief: string }>(`select brief from trades.service_requests where id = $1`, [
      h.request.id,
    ])
  ).rows[0]!.brief;
  assert.equal(brief, 'Fix a leaking kitchen tap', "the customer's own request is theirs to erase");
});

test('service job history still refuses every change except blanking a reason', async () => {
  const x = await setup();
  const booked = await x.book(x.customer);
  const { rows } = await x.pg.query<{ id: string }>(
    `insert into trades.service_events (job_id, actor_id, action, detail) values ($1, $2, 'dispute', 'Broke my sink') returning id`,
    [booked.job, x.customer],
  );
  const id = rows[0]!.id;

  for (const change of [
    `detail = 'Something else'`,
    `action = 'note'`,
    `detail = '', action = 'note'`,
  ]) {
    await assert.rejects(
      x.pg.query(`update trades.service_events set ${change} where id = $1`, [id]),
      /append-only/,
    );
  }
  await assert.rejects(
    x.pg.query(`delete from trades.service_events where id = $1`, [id]),
    /append-only/,
  );
  await x.pg.query(`update trades.service_events set detail = '' where id = $1`, [id]);
});

test("only the customer's consultation notes leave a job's scope, never the business's own text", async () => {
  const x = await setup();
  const quoted = await x.book(x.customer);
  const consult = await x.book(x.customer);
  const quoteScope =
    'Repaint walls\nNotes: two coats\nExclusions: ceiling\nMaterials: Asian Paints';
  const consultScope =
    'Consultation · 1 session\nNotes: bring floor plans\nMode: video\nNotes: my back hurts\nsince March';
  const setScope = (job: string, scope: string) =>
    x.pg.query(`update trades.service_jobs set scope = $2 where id = $1`, [job, scope]);
  await setScope(quoted.job, quoteScope);
  await setScope(consult.job, consultScope);

  await eraseTradesAccount(x.db as never, x.customer, x.phone(x.customer), x.notifier);

  const scope = async (job: string) =>
    (
      await x.pg.query<{ scope: string }>(`select scope from trades.service_jobs where id = $1`, [
        job,
      ])
    ).rows[0]!.scope;
  assert.equal(
    await scope(quoted.job),
    quoteScope,
    'a quote job has no consultation notes to strip',
  );
  assert.equal(
    await scope(consult.job),
    'Consultation · 1 session\nNotes: bring floor plans\nMode: video',
  );
});

test('erasing a business owner deletes the evidence behind their badge, returns its files, and takes the badge down', async () => {
  const x = await setup();
  const evidence = (providerId: string, key: string) =>
    x.pg.query(
      `insert into trades.provider_verification_checks (provider_id, kind, reference, storage_key, file_name, status)
       values ($1, 'identity', 'ABCDE1234F', $2, 'pan.pdf', 'approved')`,
      [providerId, key],
    );
  await evidence(x.provider, 'kyc/11111111-1111-4111-8111-111111111111.pdf');
  await evidence(x.otherProvider, 'kyc/22222222-2222-4222-8222-222222222222.pdf');
  await x.pg.query(`update trades.providers set is_verified = true`);

  const keys = await eraseTradesAccount(x.db as never, x.owner, x.phone(x.owner), x.notifier);

  assert.ok(keys.includes('kyc/11111111-1111-4111-8111-111111111111.pdf'));
  assert.ok(!keys.includes('kyc/22222222-2222-4222-8222-222222222222.pdf'));
  const left = await x.pg.query<{ provider_id: string }>(
    `select provider_id from trades.provider_verification_checks`,
  );
  assert.deepEqual(
    left.rows.map((r) => r.provider_id),
    [x.otherProvider],
    'only another owner’s evidence stays',
  );
  const badges = await x.pg.query<{ id: string; is_verified: boolean }>(
    `select id, is_verified from trades.providers order by listing_code`,
  );
  assert.deepEqual(Object.fromEntries(badges.rows.map((r) => [r.id, r.is_verified])), {
    [x.provider]: false,
    [x.otherProvider]: true,
  });
});
