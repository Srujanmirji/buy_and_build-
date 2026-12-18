import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { type CacheStore, forgetCached, responseCache } from '../../../platform/cache/response-cache.js';
import { createEstateRouter, publicListingPaths } from './listings.routes.js';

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

test("a listing's purge removes exactly the keys its public detail and similar reads were cached under", async () => {
  const entries = new Map<string, string>();
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    set: async (key: string, value: string) => entries.set(key, value),
    del: async (...keys: string[]) => keys.forEach((key) => entries.delete(key)),
  };
  const estate = {
    findPublic: async (code: string) => ({ listingCode: code }),
    similar: async () => ({ items: [] }),
    search: async () => ({ items: [], total: 0 }),
  };
  const logger = pino({ level: 'silent' });
  const server = createApp(
    logger,
    undefined,
    undefined,
    createEstateRouter(estate as never, {} as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/listings`;

  try {
    await fetch(`${base}/public/AB12CD`);
    await fetch(`${base}/public/AB12CD/similar`);
    await fetch(`${base}/public/ZZ99ZZ`);
    await fetch(`${base}/search?city=hubballi`);
    assert.equal(entries.size, 4);

    await forgetCached(store, logger, publicListingPaths('AB12CD'));

    assert.deepEqual([...entries.keys()].sort(), [
      'http:v2:/v1/listings/public/ZZ99ZZ',
      'http:v2:/v1/listings/search?city=hubballi',
    ]);
    assert.equal((await fetch(`${base}/public/AB12CD`)).headers.get('x-cache'), 'MISS');
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('a failing purge is logged, never thrown', async () => {
  const warned: unknown[] = [];
  const store = { del: async () => Promise.reject(new Error('redis away')) };

  await forgetCached(store, { warn: (context: unknown) => void warned.push(context) }, ['/v1/listings/public/AB12CD']);

  assert.equal(warned.length, 1);
});
