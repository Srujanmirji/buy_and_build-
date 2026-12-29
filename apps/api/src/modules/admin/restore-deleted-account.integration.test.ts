import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { erasedPhone } from '../identity/erased-phone.js';
import { AdminRepository } from './admin.repository.js';
import { createAdminRouter } from './admin.routes.js';

/** Deleting an account is final: staff can undo a suspension, never a deletion. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup(t: { after(fn: () => void): void }) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [admin, suspended, deleted] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, role, disabled_at) values
        ('+919800009401','admin',null),('+919800009402','buyer',now()),
        ('+919800009403','buyer',now()) returning id`,
    )
  ).rows.map((row) => row.id) as [string, string, string];
  await pg.query('update identity.users set phone = $2 where id = $1', [
    deleted,
    erasedPhone(deleted),
  ]);

  const audited: string[] = [];
  const identity = {
    headAdminPhones: [],
    isProtectedHeadAdminPhone: () => false,
    requireAdmin: async () => ({ id: admin, role: 'admin' }),
    requireRecentStaffRole: async () => ({ id: admin, role: 'admin' }),
  };
  const audit = {
    record: async () => {},
    recordBefore: async (entry: { action: string }) => void audited.push(entry.action),
  };
  const none = {} as never;
  const repository = new AdminRepository(db as never);
  const app = express();
  app.use(express.json());
  // prettier-ignore
  app.use(createAdminRouter(repository, identity as never, audit as never, none, none, none, none, none, none, none, none));
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const setDisabled = async (userId: string, isDisabled: boolean) => {
    const response = await fetch(`${origin}/users/${userId}/disabled`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ isDisabled, reason: 'Fake listings' }),
    });
    return { status: response.status, text: await response.text() };
  };
  const isDisabled = async (userId: string) =>
    (
      await pg.query<{ off: boolean }>(
        'select disabled_at is not null as off from identity.users where id = $1',
        [userId],
      )
    ).rows[0]!.off;
  const list = async () =>
    (await (await fetch(`${origin}/users`)).json()) as { id: string; isDeleted?: boolean }[];

  return { audited, deleted, isDisabled, list, pg, repository, setDisabled, suspended };
}

test('a deleted account cannot be restored, and nothing is logged as if it were', async (t) => {
  const { audited, deleted, isDisabled, setDisabled } = await setup(t);

  const response = await setDisabled(deleted, false);

  assert.equal(response.status, 409);
  assert.match(response.text, /ACCOUNT_DELETED/);
  assert.equal(await isDisabled(deleted), true);
  assert.deepEqual(audited, []);
});

test('the write itself skips an account deleted after the check', async (t) => {
  const { deleted, isDisabled, repository } = await setup(t);

  assert.equal(await repository.setUserDisabled(deleted, null), null);
  assert.equal(await isDisabled(deleted), true);
});

test('a deleted account restored before this rule can be switched off again', async (t) => {
  const { deleted, isDisabled, pg, setDisabled } = await setup(t);
  await pg.query('update identity.users set disabled_at = null where id = $1', [deleted]);

  assert.equal((await setDisabled(deleted, true)).status, 200);
  assert.equal(await isDisabled(deleted), true);
});

test('a suspended account can still be restored', async (t) => {
  const { audited, isDisabled, setDisabled, suspended } = await setup(t);

  assert.equal((await setDisabled(suspended, false)).status, 200);
  assert.equal(await isDisabled(suspended), false);
  assert.deepEqual(audited, ['user.restored']);
});

test('the user list tells a deleted account from a suspended one', async (t) => {
  const { deleted, list, suspended } = await setup(t);

  const users = await list();

  assert.equal(users.find((user) => user.id === deleted)?.isDeleted, true);
  assert.equal(users.find((user) => user.id === suspended)?.isDeleted, false);
});
