import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { zAdminOrdering } from '@buybuild/contracts/schemas';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { OrderingService } from '../orders/ordering.service.js';
import { createAdminRouter } from './admin.routes.js';

/** The ordering switch: the head admin only, by the real service, and every change audited. */
test('only the head admin turns ordering on or off, and it is recorded', async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.NODE_ENV = 'development';
  process.env.CASHFREE_CLIENT_ID = 'test-only';
  process.env.CASHFREE_CLIENT_SECRET = 'test-only';
  delete process.env.CASHFREE_ENV;
  delete process.env.MATERIALS_ORDERING;

  const row = { isOpen: false, updatedAt: new Date('2027-01-01T00:00:00Z') };
  const ordering = new OrderingService({
    getSettings: async () => ({ ...row }),
    save: async (input) => {
      row.isOpen = input.isOpen;
      return { ...row };
    },
  });
  const audited: unknown[] = [];
  const asked: (readonly string[])[] = [];
  const gate = async (token: string | undefined, roles: readonly string[]) => {
    asked.push(roles);
    if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
    if (token !== 'head') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
    return { id: 'admin-1' };
  };
  const identity = { requireStaffRole: gate, requireRecentStaffRole: gate };
  const audit = { record: async (entry: unknown) => void audited.push(entry) };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(none, identity as never, audit as never, none, none, none, none, none, none, none, undefined, undefined, undefined, ordering);
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const { port } = server.address() as { port: number };
  const send = (method: string, as: string, body?: unknown) =>
    fetch(`http://127.0.0.1:${port}/v1/admin/ordering`, {
      method,
      headers: { cookie: `${SESSION_COOKIE}=${as}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  assert.equal((await send('PUT', 'finance', { isOpen: true })).status, 403);
  assert.equal(row.isOpen, false);

  const opened = await send('PUT', 'head', { isOpen: true });
  assert.equal(opened.status, 200);
  assert.equal(zAdminOrdering.parse(await opened.json()).isOpen, true);
  assert.equal(row.isOpen, true);
  assert.equal(audited.length, 1);
  assert.equal((audited[0] as { action: string }).action, 'ordering.settings.changed');

  assert.equal((await send('PUT', 'head', { isOpen: 'yes' })).status, 400);
  assert.equal(audited.length, 1);
  assert.equal((await send('PUT', 'head', { isOpen: false })).status, 200);
  assert.ok(asked.every((roles) => roles.length === 1 && roles[0] === 'head_admin'));
});
