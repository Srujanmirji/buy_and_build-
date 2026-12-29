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
import { ForbiddenError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { createAdminRouter } from './admin.routes.js';
import { effectiveStaffRoles } from '../identity/staff-roles.js';
import { AdminRepository } from './admin.repository.js';

/**
 * Giving someone the verification role opens people's identity documents to
 * them, so it is narrow (buyer and back, never admin) and logged first.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup(
  t: { after(fn: () => void): void },
  { auditFails = false, headAdminPhones = [] as string[] } = {},
) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [admin, buyer, otherAdmin, driver] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, role) values
        ('+919800009401','admin'),('+919800009402','buyer'),
        ('+919800009403','admin'),('+919800009404','driver') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string, string];

  const audited: { action: string; subjectId: string }[] = [];
  const audit = {
    record: async () => {},
    recordBefore: async (entry: { action: string; subjectId: string }) => {
      if (auditFails) throw new Error('audit table unavailable');
      audited.push(entry);
    },
  };
  const identity = {
    headAdminPhones,
    isProtectedHeadAdminPhone: (phone: string) => headAdminPhones.includes(phone),
    async requireAdmin(token: string | undefined) {
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: admin, role: 'admin' };
    },
    async requireRecentStaffRole(token: string | undefined) {
      return identity.requireAdmin(token);
    },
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
  const { port } = server.address() as AddressInfo;

  const change = async (userId: string, verifier: unknown, token = 'admin') => {
    const response = await fetch(`http://127.0.0.1:${port}/users/${userId}/role`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ verifier }),
    });
    const body = (await response.json()) as { role?: string; code?: string };
    return [response.status, body.role ?? body.code] as const;
  };
  const roleOf = async (id: string) =>
    (await pg.query<{ role: string }>(`select role from identity.users where id = $1`, [id]))
      .rows[0]!.role;

  const staffIds = async () => {
    const response = await fetch(`http://127.0.0.1:${port}/users?role=staff`, {
      headers: { authorization: 'Bearer admin' },
    });
    return ((await response.json()) as { id: string }[]).map((u) => u.id).sort();
  };

  const setRoles = async (userId: string, staffRoles: string[]) => {
    const response = await fetch(`http://127.0.0.1:${port}/users/${userId}/staff-roles`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: 'Bearer admin' },
      body: JSON.stringify({ staffRoles }),
    });
    return [response.status, await response.json()] as const;
  };

  return { admin, buyer, otherAdmin, driver, audited, change, roleOf, repository, staffIds, setRoles };
}

test('a buyer is made a verifier and back, each time logged', async (t) => {
  const s = await setup(t);

  assert.deepEqual(await s.change(s.buyer, true), [200, 'verifier']);
  assert.equal(await s.roleOf(s.buyer), 'verifier');
  assert.deepEqual(
    (await s.repository.listUsers({ role: 'verifier' })).map((u) => u.id),
    [s.buyer],
  );
  assert.deepEqual(await s.change(s.buyer, false), [200, 'buyer']);
  assert.equal(await s.roleOf(s.buyer), 'buyer');
  assert.deepEqual(
    s.audited.map((e) => [e.action, e.subjectId]),
    [
      ['user.verifier_granted', s.buyer],
      ['user.verifier_removed', s.buyer],
    ],
  );
});

test('admins and drivers are never changed, and nobody changes their own', async (t) => {
  const s = await setup(t);

  for (const verifier of [true, false]) {
    assert.deepEqual(await s.change(s.otherAdmin, verifier), [409, 'ROLE_NOT_CHANGEABLE']);
    assert.deepEqual(await s.change(s.driver, verifier), [409, 'ROLE_NOT_CHANGEABLE']);
    assert.deepEqual(await s.change(s.admin, verifier), [409, 'CANNOT_CHANGE_OWN_ROLE']);
  }
  assert.equal(await s.roleOf(s.otherAdmin), 'admin');
  assert.equal(await s.roleOf(s.driver), 'driver');
  assert.equal(await s.roleOf(s.admin), 'admin');
  assert.deepEqual(s.audited, []);
});

test('only an admin may ask, and only with a yes or a no', async (t) => {
  const s = await setup(t);

  assert.deepEqual(await s.change(s.buyer, true, 'buyer'), [403, 'ADMIN_REQUIRED']);
  assert.deepEqual(await s.change(s.buyer, 'yes'), [400, 'INVALID_STATE']);
  assert.equal(await s.roleOf(s.buyer), 'buyer');
});

test('with no audit entry there is no change', async (t) => {
  const s = await setup(t, { auditFails: true });

  assert.deepEqual(await s.change(s.buyer, true), [503, 'AUDIT_UNAVAILABLE']);
  assert.equal(await s.roleOf(s.buyer), 'buyer');
});

test('the drivers filter on the users screen is honoured', async (t) => {
  const s = await setup(t);

  assert.deepEqual(
    (await s.repository.listUsers({ role: 'driver' })).map((u) => u.id),
    [s.driver],
  );
});

test('the change itself touches only a buyer or a verifier, whatever the route checked first', async (t) => {
  // The route reads the role, logs, then writes. If the account became an
  // admin or a driver in between, the write must not turn it into a verifier.
  const { otherAdmin, driver, repository, roleOf } = await setup(t);

  assert.equal(await repository.setVerifier(otherAdmin, true), null);
  assert.equal(await repository.setVerifier(driver, true), null);
  assert.equal(await roleOf(otherAdmin), 'admin');
  assert.equal(await roleOf(driver), 'driver');
});

test('the staff filter includes accounts that are head admin through HEAD_ADMIN_PHONES only', async (t) => {
  const without = await setup(t);
  assert.deepEqual(await without.staffIds(), [without.admin, without.otherAdmin].sort());

  const withEnv = await setup(t, { headAdminPhones: ['+919800009402'] });
  assert.deepEqual(
    await withEnv.staffIds(),
    [withEnv.admin, withEnv.otherAdmin, withEnv.buyer].sort(),
  );
});

test('head_admin is never stored for a HEAD_ADMIN_PHONES owner, so unlisting the number revokes it', async (t) => {
  // otherAdmin is the hard case: legacy role 'admin', as the backfill left it.
  const s = await setup(t, { headAdminPhones: ['+919800009403'] });
  await s.repository.setStaffRoles(s.otherAdmin, ['head_admin'], s.admin);

  const [status, body] = await s.setRoles(s.otherAdmin, ['head_admin', 'finance']);
  assert.equal(status, 200);
  assert.deepEqual(body, { id: s.otherAdmin, staffRoles: ['finance', 'head_admin'] });

  const stored = await s.repository.findUser(s.otherAdmin);
  assert.ok(stored);
  assert.equal(stored.role, 'buyer');
  assert.deepEqual(effectiveStaffRoles(stored, []), ['finance']);
});
