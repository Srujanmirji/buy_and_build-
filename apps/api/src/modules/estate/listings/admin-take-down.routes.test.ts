import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../../identity/session-cookie.js';
import { createEstateRouter } from './listings.routes.js';

/** Taking a listing down is for operations staff, and only with a reason. */
const LISTING_ID = '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f';

type Post = (id: string, body: unknown, as?: 'buyer' | 'admin') => Promise<Response>;

async function withServer(run: (post: Post, calls: unknown[]) => Promise<void>) {
  const calls: unknown[] = [];
  const estate = {
    takeDown: async (listingId: string, body: unknown, adminId: string) => {
      calls.push([listingId, body, adminId]);
      return { id: listingId, status: 'rejected' };
    },
  };
  // The session cookie decides who is asking: nobody, a buyer, or an admin.
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (token !== 'buyer' && token !== 'admin') {
        throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      }
      if (token !== 'admin') throw new ForbiddenError('FORBIDDEN', 'Admins only');
      return { id: 'admin-1' };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    createEstateRouter(estate as never, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const post: Post = (id, body, as) =>
    fetch(`http://127.0.0.1:${address.port}/v1/listings/admin/${id}/take-down`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(as ? { cookie: `${SESSION_COOKIE}=${as}` } : {}),
      },
      body: JSON.stringify(body),
    });

  try {
    await run(post, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('an admin takes a listing down with a reason', async () => {
  await withServer(async (post, calls) => {
    const response = await post(LISTING_ID, { reason: 'Fraud complaint' }, 'admin');

    assert.equal(response.status, 200);
    assert.deepEqual(calls, [[LISTING_ID, { reason: 'Fraud complaint' }, 'admin-1']]);
  });
});

test('signed out is a 401, a signed-in buyer a 403, and nothing is taken down', async () => {
  await withServer(async (post, calls) => {
    assert.equal((await post(LISTING_ID, { reason: 'Fraud complaint' })).status, 401);
    assert.equal((await post(LISTING_ID, { reason: 'Fraud complaint' }, 'buyer')).status, 403);

    assert.deepEqual(calls, []);
  });
});

test('a missing or overlong reason is a 400, a malformed id a 404', async () => {
  await withServer(async (post, calls) => {
    assert.equal((await post(LISTING_ID, {}, 'admin')).status, 400);
    assert.equal((await post(LISTING_ID, { reason: 7 }, 'admin')).status, 400);
    assert.equal((await post(LISTING_ID, { reason: 'x'.repeat(1001) }, 'admin')).status, 400);
    // The module's convention: a malformed id is a missing thing.
    assert.equal((await post('not-a-uuid', { reason: 'Fraud' }, 'admin')).status, 404);

    assert.deepEqual(calls, []);
  });
});
