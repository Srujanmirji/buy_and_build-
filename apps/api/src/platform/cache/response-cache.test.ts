import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import express from 'express';
import pino from 'pino';

import { type CacheStore, responseCache } from './response-cache.js';

const logger = pino({ level: 'silent' });

async function serve(store: CacheStore | undefined, status = 200) {
  let handlerRuns = 0;
  const app = express();
  app.get('/listings', responseCache(store, logger, 60), (_request, response) => {
    handlerRuns += 1;
    response.status(status).setHeader('X-Total-Count', '613').json({ items: [handlerRuns] });
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  return {
    get: (path = '/listings?city=bangalore') => fetch(`http://127.0.0.1:${address.port}${path}`),
    handlerRuns: () => handlerRuns,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

function memoryStore(): CacheStore & { entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => entries.set(key, value),
  };
}

test('a second identical request is served from the cache without reaching the handler', async () => {
  const store = memoryStore();
  const app = await serve(store);
  try {
    const first = await app.get();
    assert.equal(first.headers.get('x-cache'), 'MISS');
    assert.deepEqual(await first.json(), { items: [1] });

    const second = await app.get();
    assert.equal(second.headers.get('x-cache'), 'HIT');
    assert.match(second.headers.get('content-type') ?? '', /application\/json/);
    assert.deepEqual(await second.json(), { items: [1] });
    assert.equal(app.handlerRuns(), 1);

    // A different query is a different key.
    await app.get('/listings?city=mysuru');
    assert.equal(app.handlerRuns(), 2);
  } finally {
    await app.close();
  }
});

test('an error response is not cached', async () => {
  const store = memoryStore();
  const app = await serve(store, 404);
  try {
    await app.get();
    await app.get();
    assert.equal(app.handlerRuns(), 2);
    assert.equal(store.entries.size, 0);
  } finally {
    await app.close();
  }
});

test('when Redis fails, requests still succeed from the handler', async () => {
  const broken: CacheStore = {
    get: () => Promise.reject(new Error('Connection is closed.')),
    set: () => Promise.reject(new Error('Connection is closed.')),
  };
  const app = await serve(broken);
  try {
    const response = await app.get();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: [1] });
  } finally {
    await app.close();
  }
});

test('with no store configured, every request reaches the handler', async () => {
  const app = await serve(undefined);
  try {
    await app.get();
    await app.get();
    assert.equal(app.handlerRuns(), 2);
  } finally {
    await app.close();
  }
});

test('a cached response keeps its total, so a paged client can still count pages', async () => {
  const server = await serve(memoryStore());
  try {
    const first = await server.get();
    const second = await server.get();

    assert.equal(second.headers.get('x-cache'), 'HIT');
    assert.equal(first.headers.get('x-total-count'), '613');
    assert.equal(second.headers.get('x-total-count'), '613');
    assert.deepEqual(await second.json(), { items: [1] });
  } finally {
    await server.close();
  }
});
