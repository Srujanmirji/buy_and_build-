import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../../identity/session-cookie.js';
import { createEstateRouter } from './listings.routes.js';

/** Removing one photo from a live listing is for operations staff, and only with a reason. */
const LISTING_ID = '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f';
const PHOTO_ID = '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e80';

type Post = (body: unknown, as?: 'buyer' | 'admin', photoId?: string) => Promise<Response>;

async function withServer(run: (post: Post, calls: unknown[]) => Promise<void>) {
  const calls: unknown[] = [];
  const estate = {
    removePhoto: async (listingId: string, photoId: string, body: unknown, adminId: string) => {
      calls.push([listingId, photoId, body, adminId]);
    },
  };
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (token !== 'buyer' && token !== 'admin')
        throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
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

  const post: Post = (body, as, photoId = PHOTO_ID) =>
    fetch(
      `http://127.0.0.1:${address.port}/v1/listings/admin/${LISTING_ID}/photos/${photoId}/remove`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(as ? { cookie: `${SESSION_COOKIE}=${as}` } : {}),
        },
        body: JSON.stringify(body),
      },
    );

  try {
    await run(post, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('an admin removes a photo with a reason', async () => {
  await withServer(async (post, calls) => {
    const response = await post({ reason: 'Shows a phone number' }, 'admin');

    assert.equal(response.status, 204);
    assert.deepEqual(calls, [
      [LISTING_ID, PHOTO_ID, { reason: 'Shows a phone number' }, 'admin-1'],
    ]);
  });
});

test('signed out is a 401, a signed-in non-admin a 403, and nothing is removed', async () => {
  await withServer(async (post, calls) => {
    assert.equal((await post({ reason: 'Shows a phone number' })).status, 401);
    assert.equal((await post({ reason: 'Shows a phone number' }, 'buyer')).status, 403);
    assert.deepEqual(calls, []);
  });
});

test('a reason under 3 or over 300 characters, or a bad photo id, is refused', async () => {
  await withServer(async (post, calls) => {
    assert.equal((await post({ reason: 'no' }, 'admin')).status, 400);
    assert.equal((await post({ reason: 'x'.repeat(301) }, 'admin')).status, 400);
    assert.equal((await post({}, 'admin')).status, 400);
    assert.equal(
      (await post({ reason: 'Shows a phone number' }, 'admin', 'not-a-uuid')).status,
      404,
    );
    assert.deepEqual(calls, []);
  });
});
