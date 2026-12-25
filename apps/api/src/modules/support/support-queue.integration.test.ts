import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { SupportRepository } from './support.repository.js';
import { createSupportRouter, TICKETS_PER_IP_PER_HOUR } from './support.routes.js';
import { SupportService } from './support.service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

/**
 * The desk loads one page of tickets and filters it in the browser, so a ticket
 * that falls off that page is one nobody can ever answer.
 */
test('open tickets always come before handled ones, however many have been handled', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const support = new SupportRepository(db as never);

  // 100 urgent tickets, all answered: a full page that used to sort first for ever.
  await pg.query(
    `insert into support.tickets (ticket_code, name, email, category, priority, message, status, response_note, created_at, responded_at)
     select 'OLD-' || n, 'Asha', 'asha@example.in', 'General Query', 'urgent', 'Please help me with this.', 'answered', 'Sorted.',
            now() - interval '30 days', now() - make_interval(hours => n)
     from generate_series(1, 100) n`,
  );
  const waiting = async (code: string, priority: string, hoursAgo: number) =>
    pg.query(
      `insert into support.tickets (ticket_code, name, email, category, priority, message, created_at)
       values ($1, 'Ravi', 'ravi@example.in', 'General Query', $2, 'Please help me with this.', now() - make_interval(hours => $3))`,
      [code, priority, hoursAgo],
    );
  await waiting('NEW', 'standard', 1);
  await waiting('WAITED', 'standard', 5);
  await waiting('URGENT', 'urgent', 0);

  const queue = await support.listForReview();

  assert.deepEqual(
    queue.slice(0, 5).map((ticket) => ticket.ticketCode),
    ['URGENT', 'WAITED', 'NEW', 'OLD-1', 'OLD-2'],
    'urgent, then oldest; handled ones after, latest reply first',
  );
});

test('one network cannot flood the desk by making up addresses', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(
    createSupportRouter(
      { open: async () => ({ ticketCode: 'BNB-HELP-1' }) } as never,
      { requireUser: async () => assert.fail('signed out') } as never,
    ),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const send = async (ip: string) =>
    (
      await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/tickets`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Real-IP': ip },
        body: '{}',
      })
    ).status;

  for (let n = 0; n < TICKETS_PER_IP_PER_HOUR; n += 1) assert.equal(await send('203.0.113.1'), 201);
  assert.equal(await send('203.0.113.1'), 429);
  assert.equal(await send('203.0.113.2'), 201, 'another visitor is not refused for the first');
});

test('a customer reads their own tickets, and only an answer written for them', async (t) => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const person = async (phone: string) =>
    (await pg.query<{ id: string }>('insert into identity.users (phone) values ($1) returning id', [phone])).rows[0]!.id;
  const me = await person('+919000000001');
  const other = await person('+919000000002');
  const staff = await person('+919000000003');

  const ticket = async (code: string, userId: string, daysAgo: number, status = 'open', note: string | null = null) =>
    (
      await pg.query<{ id: string }>(
        `insert into support.tickets (ticket_code, user_id, name, email, category, message, status, response_note, responded_at, created_at)
         values ($1, $2, 'Asha', 'asha@example.in', 'General Query', 'Please help me with this.', $3::support.ticket_status, $4,
                 case when $3::text = 'open' then null else now() end, now() - make_interval(days => $5)) returning id`,
        [code, userId, status, note, daysAgo],
      )
    ).rows[0]!.id;

  // Written before answers were shown to customers: a record for the team.
  await ticket('OLD', me, 3, 'answered', 'INTERNAL-old: refunded, called and confirmed');
  const answered = await ticket('NEW', me, 2);
  const shut = await ticket('SHUT', me, 1);
  await ticket('WAITING', me, 0);
  await ticket('THEIRS', other, 0);

  const support = new SupportService(new SupportRepository(db as never));
  await support.respond({ id: answered, status: 'answered', note: '  We refunded the duplicate charge.  ', adminUserId: staff });
  await support.respond({ id: shut, status: 'closed', note: 'INTERNAL-closed: duplicate', adminUserId: staff });

  const app = express();
  app.use(
    createSupportRouter(support, {
      requireUser: async (token: string | undefined) => {
        if (token !== 'mine') throw new UnauthorizedError('SIGN_IN_REQUIRED', 'Sign in');
        return { id: me };
      },
    } as never),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/tickets`;

  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { headers: { authorization: 'Bearer mine' } });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.doesNotMatch(body, /INTERNAL|Asha|asha@|THEIRS/);
  const mine = JSON.parse(body) as Record<string, unknown>[];
  assert.deepEqual(
    mine.map((row) => [row.ticketCode, row.status, row.answer, row.answeredAt !== null]),
    [
      ['WAITING', 'open', null, false],
      ['SHUT', 'closed', null, true],
      ['NEW', 'answered', 'We refunded the duplicate charge.', true],
      ['OLD', 'answered', null, true],
    ],
  );
  assert.deepEqual(Object.keys(mine[0]!).sort(), [
    'answer',
    'answeredAt',
    'category',
    'createdAt',
    'message',
    'status',
    'ticketCode',
  ]);
});

test('an answer the customer will read is bounded and clean', async () => {
  const support = new SupportService({ respond: async () => assert.fail('nothing is written') } as never);
  const respond = (note: string) => support.respond({ id: 'x', status: 'answered', note, adminUserId: 'a' });

  await assert.rejects(() => respond('a'.repeat(4001)), { code: 'ANSWER_TOO_LONG' });
  await assert.rejects(() => respond('what a chutiya'), { code: 'TEXT_NOT_ALLOWED' });
});
