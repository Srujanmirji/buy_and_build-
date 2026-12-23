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
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { SupportRepository } from './support.repository.js';
import { createSupportRouter, TICKETS_PER_IP_PER_HOUR } from './support.routes.js';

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
