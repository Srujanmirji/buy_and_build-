import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { type CacheStore, responseCache } from '../../../platform/cache/response-cache.js';
import { UnauthorizedError } from '../../../platform/http/app-error.js';
import { createEstateRouter } from './listings.routes.js';

test('a view is counted per request, with the viewer only when the session is good', async () => {
  const store: CacheStore = { get: async () => null, set: async () => undefined };
  const seen: Array<[string, string | null]> = [];
  const estate = {
    recordView: async (code: string, viewer: string | null) => {
      seen.push([code, viewer]);
    },
    findUnavailable: async () => ({ reason: 'paused' }),
  };
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'good') throw new UnauthorizedError('SESSION_INVALID', 'expired');
      return { id: 'user-1' };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    createEstateRouter(estate as never, identity as never, responseCache(store, pino({ level: 'silent' }), 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/listings/public`;

  try {
    const anonymous = await fetch(`${base}/BNB-1/views`, { method: 'POST' });
    const stale = await fetch(`${base}/BNB-2/views`, { method: 'POST', headers: { cookie: 'bnb_session=bad' } });
    await fetch(`${base}/BNB-3/views`, { method: 'POST', headers: { cookie: 'bnb_session=good' } });
    assert.equal(anonymous.status, 204);
    assert.equal(stale.status, 204);
    assert.equal(anonymous.headers.get('x-cache'), null);

    const unavailable = await fetch(`${base}/BNB-1/unavailable`);
    assert.equal(unavailable.headers.get('x-cache'), null);
    assert.deepEqual(seen, [['BNB-1', null], ['BNB-2', null], ['BNB-3', 'user-1']]);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
