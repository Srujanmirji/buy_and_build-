import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { ForbiddenError } from '../../../platform/http/app-error.js';
import { createProjectsRouter } from './projects.routes.js';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const BUILDER_ID = '22222222-2222-4222-8222-222222222222';
const CHECKED = { isVerified: true, reraNumber: 'PRM/KA/RERA/1', reraState: 'Karnataka' };

/**
 * The audit log names whoever is signed in, so the staff routes must hand the
 * service the admin they checked, and a non-admin must not reach it at all.
 */
test('the staff routes pass the signed-in admin to the service, and refuse anyone else', async () => {
  const calls: unknown[][] = [];
  const projects = {
    setReraVerified: async (...args: unknown[]) => {
      calls.push(['rera', ...args]);
      return {};
    },
    setBuilderVerified: async (...args: unknown[]) => {
      calls.push(['builder', ...args]);
      return {};
    },
    moderate: async (...args: unknown[]) => {
      calls.push(['moderate', ...args]);
      return {};
    },
  };
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      // The session token and the user id differ, so a route that forwards the token is caught.
      if (token !== 'admin-session-token')
        throw new ForbiddenError('ADMIN_REQUIRED', 'This action requires an administrator account');
      return { id: 'admin-1', role: 'admin' };
    },
    requireUser: async (token: string | undefined) => ({ id: token ?? 'nobody' }),
  };

  const server = createApp(
    pino({ level: 'silent' }),
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    undefined, // trades
    undefined, // observability
    undefined, // admin
    undefined, // premium
    undefined, // reveals
    undefined, // seller
    undefined, // support
    undefined, // delivery
    undefined, // agent applications
    undefined, // services
    createProjectsRouter(projects as never, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/projects/admin`;
  const send = (method: string, path: string, user: string, body: unknown) =>
    fetch(base + path, {
      method,
      headers: { authorization: `Bearer ${user}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const requests: [string, string, unknown][] = [
    ['POST', `/${PROJECT_ID}/rera-verified`, CHECKED],
    ['POST', `/builders/${BUILDER_ID}/verified`, { isVerified: false }],
    ['PATCH', `/${PROJECT_ID}/moderate`, { decision: 'approve' }],
  ];

  try {
    for (const [method, path, body] of requests) {
      const refused = await send(method, path, 'buyer-1', body);
      assert.equal(refused.status, 403, path);
      await refused.arrayBuffer();
    }
    assert.deepEqual(calls, []);

    for (const [method, path, body] of requests) {
      const done = await send(method, path, 'admin-session-token', body);
      assert.equal(done.status, 200, path);
      await done.arrayBuffer();
    }
    assert.deepEqual(calls, [
      ['rera', PROJECT_ID, CHECKED, 'admin-1'],
      ['builder', BUILDER_ID, false, 'admin-1'],
      ['moderate', PROJECT_ID, { decision: 'approve' }, 'admin-1'],
    ]);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
