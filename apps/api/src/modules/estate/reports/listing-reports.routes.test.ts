import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../../identity/session-cookie.js';
import { createListingReportsRouter } from './listing-reports.routes.js';

/** The HTTP edge of reports: who may call what, and what a body must hold. */
const LISTING_ID = '3f1c1d6e-1111-4a4a-9b9b-000000000001';

async function serve() {
  const calls: { method: string; args: unknown[] }[] = [];
  const reports = {
    report: async (...args: unknown[]) => {
      calls.push({ method: 'report', args });
      return { status: 'received' };
    },
    openReports: async () => {
      calls.push({ method: 'openReports', args: [] });
      return [];
    },
    resolve: async (...args: unknown[]) => {
      calls.push({ method: 'resolve', args });
      return { listingCode: 'PROP-2026-000001', status: 'published', reportsClosed: 1 };
    },
  };
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'buyer' && token !== 'admin') throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: token, role: token };
    },
    requireAdmin: async (token: string | undefined) => {
      if (token !== 'admin') throw new ForbiddenError('FORBIDDEN', 'Admins only');
      return { id: 'admin', role: 'admin' };
    },
  };

  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    createListingReportsRouter(reports as never, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const call = (path: string, init: RequestInit & { as?: string } = {}) =>
    fetch(`http://127.0.0.1:${address.port}/v1/listings${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init.as ? { cookie: `${SESSION_COOKIE}=${init.as}` } : {}),
      },
    });

  return {
    calls,
    call,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

test('a signed-in buyer can report; a stranger cannot', async () => {
  const app = await serve();
  try {
    const body = JSON.stringify({ reason: 'sold_or_rented' });

    assert.equal((await app.call('/PROP-2026-000001/reports', { method: 'POST', body })).status, 401);
    const response = await app.call('/PROP-2026-000001/reports', { method: 'POST', body, as: 'buyer' });

    assert.equal(response.status, 201);
    assert.deepEqual(app.calls[0]?.args, ['PROP-2026-000001', 'buyer', { reason: 'sold_or_rented' }]);
  } finally {
    await app.close();
  }
});

test('a report needs one of the three reasons, and a note of reasonable length', async () => {
  const app = await serve();
  try {
    for (const body of [{}, { reason: 'spam' }, { reason: 'wrong_info', note: 'x'.repeat(501) }]) {
      const response = await app.call('/PROP-2026-000001/reports', {
        method: 'POST',
        body: JSON.stringify(body),
        as: 'buyer',
      });
      assert.equal(response.status, 400, JSON.stringify(body).slice(0, 40));
    }
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('only admins see reported listings or resolve them', async () => {
  const app = await serve();
  try {
    const resolve = JSON.stringify({ decision: 'dismiss' });

    assert.equal((await app.call('/admin/reports', { as: 'buyer' })).status, 403);
    assert.equal(
      (await app.call(`/admin/${LISTING_ID}/reports/resolve`, { method: 'POST', body: resolve, as: 'buyer' }))
        .status,
      403,
    );
    assert.equal((await app.call('/admin/reports', { as: 'admin' })).status, 200);
    assert.equal(
      (await app.call(`/admin/${LISTING_ID}/reports/resolve`, { method: 'POST', body: resolve, as: 'admin' }))
        .status,
      200,
    );
  } finally {
    await app.close();
  }
});

test('"admin" is never mistaken for a listing code', async () => {
  const app = await serve();
  try {
    await app.call('/admin/reports', { as: 'admin' });

    assert.deepEqual(app.calls.map((call) => call.method), ['openReports']);
  } finally {
    await app.close();
  }
});

test('a resolve with an unknown decision or a malformed id goes nowhere', async () => {
  const app = await serve();
  try {
    const bad = await app.call(`/admin/${LISTING_ID}/reports/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'delete' }),
      as: 'admin',
    });
    const malformed = await app.call('/admin/not-a-uuid/reports/resolve', {
      method: 'POST',
      body: JSON.stringify({ decision: 'dismiss' }),
      as: 'admin',
    });

    assert.equal(bad.status, 400);
    assert.equal(malformed.status, 404);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});
