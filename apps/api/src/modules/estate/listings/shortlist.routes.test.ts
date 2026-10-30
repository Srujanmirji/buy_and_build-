import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { UnauthorizedError } from '../../../platform/http/app-error.js';
import { createEstateRouter } from './listings.routes.js';

/** The shortlist is a signed-in buyer's own; the HTTP layer must say so. */
async function withServer(signedIn: boolean, run: (base: string, calls: string[]) => Promise<void>) {
  const calls: string[] = [];
  const estate = {
    shortlist: async (userId: string) => {
      calls.push(`list:${userId}`);
      return { items: [] };
    },
    addToShortlist: async (userId: string, code: string) => void calls.push(`add:${userId}:${code}`),
    removeFromShortlist: async (userId: string, code: string) => void calls.push(`remove:${userId}:${code}`),
  };
  const identity = {
    requireUser: async () => {
      if (!signedIn) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in first');
      return { id: 'buyer-1' };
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

  try {
    await run(`http://127.0.0.1:${address.port}/v1/listings/shortlist`, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('saving, listing and removing act for the signed-in buyer', async () => {
  await withServer(true, async (base, calls) => {
    assert.equal((await fetch(`${base}/PROP-1`, { method: 'PUT' })).status, 204);
    assert.equal((await fetch(`${base}/PROP-1`, { method: 'DELETE' })).status, 204);
    const list = await fetch(base);
    assert.equal(list.status, 200);
    assert.deepEqual(await list.json(), { items: [] });

    assert.deepEqual(calls, ['add:buyer-1:PROP-1', 'remove:buyer-1:PROP-1', 'list:buyer-1']);
  });
});

test('a signed-out visitor is refused and nothing is saved', async () => {
  await withServer(false, async (base, calls) => {
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await fetch(`${base}/PROP-1`, { method: 'PUT' })).status, 401);
    assert.equal((await fetch(`${base}/PROP-1`, { method: 'DELETE' })).status, 401);

    assert.deepEqual(calls, []);
  });
});
