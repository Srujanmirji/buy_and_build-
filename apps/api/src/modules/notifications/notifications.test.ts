import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService, prepare } from './notifications.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * Notifications against the real migrations, in real Postgres.
 *
 * The behaviours that matter here are the database's — the unique dedupe
 * key, the CHECK constraints, a rollback taking the row with it — so they are
 * asserted against Postgres rather than against what I believe it does.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [user] = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919845012345') returning id`,
    )
  ).rows;
  const repository = new NotificationsRepository();
  return { pg, db, userId: user!.id, service: new NotificationsService(repository) };
}

const count = async (pg: PGlite) =>
  (await pg.query<{ n: number }>('select count(*)::int as n from notifications.notifications')).rows[0]!.n;

test('a notification is recorded', async () => {
  const { pg, db, userId, service } = await setup();

  const id = await service.record(db as never, {
    userId,
    kind: 'order_delivered',
    title: 'Delivered',
    body: '#BNB-2026-000123 was delivered.',
    link: '/order/BNB-2026-000123',
    dedupeKey: 'order:BNB-2026-000123:delivered',
  });

  assert.ok(id);
  assert.equal(await count(pg), 1);
});

test('the same event twice is recorded once', async () => {
  // Razorpay sends duplicate webhooks. The second "Order confirmed" must not exist.
  const { pg, db, userId, service } = await setup();
  const event = {
    userId,
    kind: 'order_confirmed' as const,
    title: 'Order confirmed',
    body: '#BNB-1 · ₹48,200.',
    dedupeKey: 'order:BNB-1:confirmed',
  };

  const first = await service.record(db as never, event);
  const second = await service.record(db as never, event);

  assert.ok(first);
  assert.equal(second, null);
  assert.equal(await count(pg), 1);
});

test('events with no dedupe key can repeat', async () => {
  // A second support reply on the same ticket deserves its own notification.
  const { pg, db, userId, service } = await setup();
  const reply = { userId, kind: 'support_replied' as const, title: 'We replied', body: 'Hello.' };

  await service.record(db as never, reply);
  await service.record(db as never, reply);

  assert.equal(await count(pg), 2);
});

test('a rolled-back transaction takes its notification with it', async () => {
  // The whole design: the notification and the event commit together or not at all.
  const { pg, db, userId, service } = await setup();

  await assert.rejects(
    db.transaction(async (tx) => {
      await service.record(tx as never, {
        userId,
        kind: 'order_delivered',
        title: 'Delivered',
        body: 'It arrived.',
        dedupeKey: 'order:BNB-2:delivered',
      });
      throw new Error('the delivery failed after the notification was written');
    }),
  );

  assert.equal(await count(pg), 0);
});

test('text that would break a database rule is repaired, not refused', async () => {
  // A refusal here would roll back the delivery it rides in.
  const { pg, db, userId, service } = await setup();

  const id = await service.record(db as never, {
    userId,
    kind: 'seller_application_rejected',
    title: 'x'.repeat(300),
    body: 'y'.repeat(5000),
    link: 'https://evil.example/phish',
  });

  assert.ok(id);
  const [row] = (
    await pg.query<{ title: string; body: string; link: string | null }>(
      'select title, body, link from notifications.notifications',
    )
  ).rows;
  assert.equal(row!.title.length, 80);
  assert.equal(row!.body.length, 240);
  assert.equal(row!.link, null, 'an external link is dropped, not stored');
});

test('a phone number in free text never reaches a lock screen', () => {
  // A reviewer's note or a support reply can contain one; the contact-gating
  // rule is that a number is never in a payload unless revealed.
  for (const body of [
    'Call me on 9845012345 to fix this',
    'Reach +91 98450 12345 today',
    'or 91-98450-12345',
  ]) {
    const prepared = prepare({ userId: 'u', kind: 'support_replied', title: 'Reply', body });
    assert.doesNotMatch(prepared.body, /98450/, body);
    assert.match(prepared.body, /\[number removed\]/);
  }
});

test('an order code with long digit runs is not mistaken for a phone number', () => {
  const prepared = prepare({
    userId: 'u',
    kind: 'order_delivered',
    title: 'Delivered',
    body: '#BNB-2026-000123 was delivered. Total ₹48,200.',
  });
  assert.equal(prepared.body, '#BNB-2026-000123 was delivered. Total ₹48,200.');
});

test('an empty body still says something', () => {
  const prepared = prepare({ userId: 'u', kind: 'support_replied', title: 'Reply', body: '   ' });
  assert.equal(prepared.body, 'Open the app for details.');
});
