import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { InboxRepository } from './inbox.repository.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * The inbox, against the real migrations. What matters is the database's
 * behaviour: whose rows a query can reach, and the order they come back in.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const users = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919845012345'), ('+919845054321') returning id`,
    )
  ).rows;
  const insert = async (userId: string, title: string, minutesAgo: number, read = false) =>
    (
      await pg.query<{ id: string }>(
        `insert into notifications.notifications (user_id, kind, title, body, link, created_at, read_at)
         values ($1, 'order_delivered', $2, 'It arrived.', '/order/BNB-1',
                 now() - make_interval(mins => $3::int), case when $4::boolean then now() end)
         returning id`,
        [userId, title, minutesAgo, read],
      )
    ).rows[0]!.id;
  return { pg, inbox: new InboxRepository(db as never), me: users[0]!.id, other: users[1]!.id, insert };
}

test('a page is my own notifications, newest first, with the unread count across all of them', async () => {
  const { inbox, me, other, insert } = await setup();
  await insert(me, 'Oldest', 30);
  await insert(me, 'Newest', 1);
  await insert(me, 'Middle', 10, true);
  await insert(other, 'Not mine', 0);

  const page = await inbox.page(me, 1, 2);

  assert.deepEqual(
    page.items.map((item) => item.title),
    ['Newest', 'Middle'],
  );
  assert.equal(page.hasMore, true);
  assert.equal(page.unreadCount, 2);
  assert.equal(page.items[1]!.readAt instanceof Date, true);
  assert.equal(page.items[0]!.readAt, null);

  const last = await inbox.page(me, 2, 2);
  assert.deepEqual(
    last.items.map((item) => item.title),
    ['Oldest'],
  );
  assert.equal(last.hasMore, false);
});

test('marking one read touches only my own row, and twice is harmless', async () => {
  const { pg, inbox, me, other, insert } = await setup();
  const mine = await insert(me, 'Mine', 1);
  const theirs = await insert(other, 'Theirs', 1);

  await inbox.markRead(me, mine);
  await inbox.markRead(me, mine);
  await inbox.markRead(me, theirs);

  const rows = (
    await pg.query<{ id: string; read: boolean }>(
      'select id, read_at is not null as read from notifications.notifications',
    )
  ).rows;
  assert.equal(rows.find((row) => row.id === mine)!.read, true);
  assert.equal(rows.find((row) => row.id === theirs)!.read, false, "someone else's stays unread");
});

test('a second mark keeps the first read time', async () => {
  const { pg, inbox, me, insert } = await setup();
  const id = await insert(me, 'Read long ago', 60, true);
  const before = (await pg.query<{ at: string }>('select read_at::text as at from notifications.notifications')).rows[0]!.at;

  await inbox.markRead(me, id);

  const after = (await pg.query<{ at: string }>('select read_at::text as at from notifications.notifications')).rows[0]!.at;
  assert.equal(after, before);
});

test('mark all read clears my badge and leaves other inboxes alone', async () => {
  const { inbox, me, other, insert } = await setup();
  await insert(me, 'One', 2);
  await insert(me, 'Two', 1);
  await insert(other, 'Theirs', 1);

  await inbox.markAllRead(me);

  assert.equal((await inbox.page(me, 1, 20)).unreadCount, 0);
  assert.equal((await inbox.page(other, 1, 20)).unreadCount, 1);
});
