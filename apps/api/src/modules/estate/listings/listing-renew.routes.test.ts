import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { UnauthorizedError } from '../../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../../identity/session-cookie.js';
import { createEstateRouter } from './listings.routes.js';

/** Renew is the owner's own, signed in, on a listing id. */
const LISTING_ID = '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f';

async function withServer(
  run: (
    renew: (id: string, signedIn?: boolean) => Promise<Response>,
    calls: unknown[],
  ) => Promise<void>,
) {
  const calls: unknown[] = [];
  const estate = {
    renew: async (listingId: string, userId: string) => {
      calls.push([listingId, userId]);
      return { id: listingId, status: 'published' };
    },
  };
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'owner') throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: 'owner-1' };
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

  const renew = (id: string, signedIn = true) =>
    fetch(`http://127.0.0.1:${address.port}/v1/listings/${id}/renew`, {
      method: 'POST',
      headers: signedIn ? { cookie: `${SESSION_COOKIE}=owner` } : {},
    });

  try {
    await run(renew, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('the owner renews a listing by its id', async () => {
  await withServer(async (renew, calls) => {
    const response = await renew(LISTING_ID);

    assert.equal(response.status, 200);
    assert.deepEqual(calls, [[LISTING_ID, 'owner-1']]);
  });
});

test('signed out is a 401 and a malformed id a 404, and nothing is renewed', async () => {
  await withServer(async (renew, calls) => {
    assert.equal((await renew(LISTING_ID, false)).status, 401);
    assert.equal((await renew('not-a-uuid')).status, 404);

    assert.deepEqual(calls, []);
  });
});
