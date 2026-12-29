import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { type CacheStore, forgetCached, responseCache } from '../../platform/cache/response-cache.js';
import { createTradesRouter, publicProviderPaths } from './trades.routes.js';

/**
 * The Redis cache stores a response by URL and replays it to whoever asks next.
 * `/:listingCode` matches any single segment, so the real hazard is `/mine`: it must
 * keep answering each user from their own data, never from a stored copy.
 */
test('provider search and detail are cached; the signed-in routes never are', async () => {
  const entries = new Map<string, string>();
  const store: CacheStore = {
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => entries.set(key, value),
  };
  const calls: string[] = [];
  const trades = {
    search: async () => {
      calls.push('search');
      return { items: [], total: 0 };
    },
    findPublic: async (code: string) => {
      calls.push(`detail:${code}`);
      return { listingCode: code };
    },
    listMine: async (userId: string) => {
      calls.push(`mine:${userId}`);
      return { items: [], owner: userId };
    },
    listMyInterests: async (userId: string) => {
      calls.push(`interests:${userId}`);
      return { items: [], owner: userId };
    },
  };
  const identity = { requireUser: async (token: string | undefined) => ({ id: token ?? 'nobody' }) };
  const logger = pino({ level: 'silent' });

  const server = createApp(
    logger,
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    createTradesRouter(trades as never, identity as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/providers`;
  const as = (user: string) => ({ headers: { authorization: `Bearer ${user}` } });
  const cacheState = async (response: Response) => {
    await response.arrayBuffer();
    return response.headers.get('x-cache');
  };

  try {
    for (const path of ['/search?city=pune', '/PRO-1']) {
      assert.equal(await cacheState(await fetch(base + path)), 'MISS', path);
      assert.equal(await cacheState(await fetch(base + path)), 'HIT', path);
    }

    // `/mine` must answer each user from their own data, twice over, never from the cache.
    for (const path of ['/mine', '/me/interests']) {
      const a1 = await fetch(base + path, as('user-a'));
      assert.equal(a1.headers.get('x-cache'), null, path);
      assert.deepEqual(await a1.json(), { items: [], owner: 'user-a' }, path);
      assert.equal(await cacheState(await fetch(base + path, as('user-a'))), null, path);
      const b = await fetch(base + path, as('user-b'));
      assert.equal(b.headers.get('x-cache'), null, path);
      assert.deepEqual(await b.json(), { items: [], owner: 'user-b' }, path);
    }

    assert.deepEqual(calls, [
      'search',
      'detail:PRO-1',
      'mine:user-a',
      'mine:user-a',
      'mine:user-b',
      'interests:user-a',
      'interests:user-a',
      'interests:user-b',
    ]);
    assert.deepEqual(
      [...entries.keys()].sort(),
      ['http:v2:/v1/providers/PRO-1', 'http:v2:/v1/providers/search?city=pune'],
    );
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('a blank limit or price is one not asked for, not a page of none', async () => {
  const limits: unknown[] = [];
  const prices: unknown[] = [];
  const trades = {
    search: async (filters: { limit?: number; maxPricePaise?: number }) => {
      limits.push(filters.limit);
      prices.push(filters.maxPricePaise);
      return { items: [], total: 0 };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    createTradesRouter(trades as never, {} as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    for (const query of ['', '?limit=', '?limit=%20', '?limit=ten', '?limit=12']) {
      await fetch(`http://127.0.0.1:${address.port}/v1/providers/search${query}`);
    }
    assert.deepEqual(limits, [undefined, undefined, undefined, undefined, 12]);
    prices.length = 0;
    for (const query of ['?maxPricePaise=', '?maxPricePaise=0', '?maxPricePaise=500']) {
      const answer = await fetch(`http://127.0.0.1:${address.port}/v1/providers/search${query}`);
      assert.equal(answer.status, 200);
    }
    assert.deepEqual(prices, [undefined, 0, 500]);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test("a business's purge drops its own cached read and leaves the others", async () => {
  const entries = new Map<string, string>();
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    set: async (key: string, value: string) => entries.set(key, value),
    del: async (...keys: string[]) => keys.forEach((key) => entries.delete(key)),
  };
  const trades = { findPublic: async (code: string) => ({ listingCode: code }) };
  const logger = pino({ level: 'silent' });
  const server = createApp(
    logger,
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    createTradesRouter(trades as never, {} as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const read = async (code: string) => {
      const response = await fetch(`http://127.0.0.1:${address.port}/v1/providers/${code}`);
      await response.arrayBuffer();
      return response.headers.get('x-cache');
    };
    assert.equal(await read('PRO-1'), 'MISS');
    assert.equal(await read('PRO-1'), 'HIT');
    await read('PRO-2');

    await forgetCached(store, logger, publicProviderPaths('PRO-1'));

    assert.equal(await read('PRO-1'), 'MISS');
    assert.equal(await read('PRO-2'), 'HIT');
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('the count of businesses by trade is read once for each city', async () => {
  const entries = new Map<string, string>();
  const store: CacheStore = {
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => entries.set(key, value),
  };
  const cities: string[] = [];
  const trades = {
    categoryCounts: async (city: string) => {
      cities.push(city);
      return { items: [] };
    },
  };
  const logger = pino({ level: 'silent' });
  const server = createApp(
    logger,
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    createTradesRouter(trades as never, {} as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    for (const city of ['pune', 'pune', 'hubballi']) {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/v1/providers/category-counts?city=${city}`,
      );
      assert.equal(response.status, 200);
      await response.arrayBuffer();
    }
    assert.deepEqual(cities, ['pune', 'hubballi']);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
