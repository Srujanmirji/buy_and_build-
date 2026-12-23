import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import type { StaffRole } from '@buybuild/contracts/types';
import express from 'express';
import { pino } from 'pino';

import { createErrorHandler } from '../../../platform/http/error.middleware.js';
import { ForbiddenError } from '../../../platform/http/app-error.js';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import { createServicesRouter } from './services.routes.js';

/**
 * Which role may call what. The console shows each role only the sections it may
 * read (ServiceWorkspacePage), so a change here has to be made there too.
 */
const PROVIDER = '11111111-1111-4111-8111-111111111111';
const CALLS = [
  ['GET', '/admin/providers'],
  ['PUT', `/admin/providers/${PROVIDER}`],
  ['GET', '/admin/workspace'],
  ['GET', '/admin/enquiries'],
] as const;

const MAY_CALL: Record<StaffRole, boolean[]> = {
  head_admin: [true, true, true, true],
  moderator: [true, true, false, false],
  verifier: [true, false, false, false],
  catalogue_ops: [false, false, true, true],
  support: [false, false, true, false],
  finance: [false, false, false, false],
};

for (const role of Object.keys(MAY_CALL) as StaffRole[]) {
  test(`${role} reaches only the service operations meant for them`, async (t) => {
    const requireStaffRole = async (_token: unknown, allowed: readonly StaffRole[]) => {
      if (!hasAnyStaffRole([role], allowed)) throw new ForbiddenError('STAFF_ROLE_REQUIRED', 'No.');
      return { id: 'staff', staffRoles: [role] };
    };
    const identity = {
      requireStaffRole,
      requireVerifier: (token: unknown) => requireStaffRole(token, ['verifier']),
    };
    const service = {
      providerReviewList: async () => [],
      reviewProvider: async () => ({}),
      workspace: async () => ({}),
    };
    const app = express();
    app.use(express.json());
    app.use(
      createServicesRouter(
        service as never,
        identity as never,
        { enquiries: async () => [] } as never,
        {} as never,
      ),
    );
    app.use(createErrorHandler(pino({ enabled: false })));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const allowed = [];
    for (const [method, path] of CALLS) {
      const response = await fetch(`${origin}${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(method === 'PUT'
          ? { body: JSON.stringify({ status: 'paused', reason: 'Reported by several customers.' }) }
          : {}),
      });
      allowed.push(response.status === 200);
    }
    assert.deepEqual(allowed, MAY_CALL[role]);
  });
}
