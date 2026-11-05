import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { type CacheStore, responseCache } from '../../../platform/cache/response-cache.js';
import { createEstateRouter } from './listings.routes.js';

/** The Redis cache must sit on the public reads and nowhere a session is read. */
test('public search is served from the cache; the signed-in shortlist never is', async () => {
  const entries = new Map<string, string>();
  const store: CacheStore = {
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => entries.set(key, value),
  };
  const calls: string[] = [];
  const estate = {
    search: async () => {
      calls.push('search');
      return { items: [], total: 0 };
    },
    shortlist: async (userId: string) => {
      calls.push(`shortlist:${userId}`);
      return { items: [] };
    },
  };
  const identity = { requireUser: async () => ({ id: 'buyer-1' }) };
  const logger = pino({ level: 'silent' });

  const server = createApp(
    logger,
    undefined,
    undefined,
    createEstateRouter(estate as never, identity as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/listings`;

  try {
    const first = await fetch(`${base}/search?city=bangalore`);
    const second = await fetch(`${base}/search?city=bangalore`);
    assert.equal(first.headers.get('x-cache'), 'MISS');
    assert.equal(second.headers.get('x-cache'), 'HIT');
    assert.equal(second.headers.get('cache-control'), 'public, max-age=30, s-maxage=60');

    await fetch(`${base}/shortlist`);
    const shortlist = await fetch(`${base}/shortlist`);
    assert.equal(shortlist.headers.get('x-cache'), null);

    assert.deepEqual(calls, ['search', 'shortlist:buyer-1', 'shortlist:buyer-1']);
    assert.deepEqual([...entries.keys()], ['http:v2:/v1/listings/search?city=bangalore']);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
