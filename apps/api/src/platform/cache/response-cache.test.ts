import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express from 'express';
import pino from 'pino';

import { type CacheStore, forgetAfterWrite, responseCache } from './response-cache.js';

const logger = pino({ level: 'silent' });

async function serve(store: CacheStore | undefined, status = 200) {
  let handlerRuns = 0;
  const app = express();
  app.get('/listings', responseCache(store, logger, 60), (_request, response) => {
    handlerRuns += 1;
    response.status(status).setHeader('X-Total-Count', '613').setHeader('X-Card-Count', '240').json({ items: [handlerRuns] });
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

test('a cached response keeps its totals, so a paged client can still count pages and cards', async () => {
  const server = await serve(memoryStore());
  try {
    const first = await server.get();
    const second = await server.get();

    assert.equal(second.headers.get('x-cache'), 'HIT');
    assert.equal(first.headers.get('x-total-count'), '613');
    assert.equal(second.headers.get('x-total-count'), '613');
    assert.equal(first.headers.get('x-card-count'), '240');
    assert.equal(second.headers.get('x-card-count'), '240');
    assert.deepEqual(await second.json(), { items: [1] });
  } finally {
    await server.close();
  }
});

async function serveShareable(store: CacheStore | undefined, status = 200) {
  const app = express();
  app.get('/categories', responseCache(store, logger, 600, { shareable: true }), (_request, response) => {
    response.status(status).json({ items: ['cement'] });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  return {
    get: () => fetch(`http://127.0.0.1:${address.port}/categories`),
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

test('a shareable read tells browsers and the edge they may keep it, on a miss and a hit', async () => {
  const server = await serveShareable(memoryStore());
  try {
    const miss = await server.get();
    const hit = await server.get();
    assert.equal(miss.headers.get('cache-control'), 'public, max-age=60, s-maxage=600');
    assert.equal(hit.headers.get('x-cache'), 'HIT');
    assert.equal(hit.headers.get('cache-control'), 'public, max-age=60, s-maxage=600');
  } finally {
    await server.close();
  }
});

test('an error is never marked shareable, so no edge keeps it', async () => {
  const server = await serveShareable(memoryStore(), 500);
  try {
    assert.equal((await server.get()).headers.get('cache-control'), null);
  } finally {
    await server.close();
  }
});

test('without Redis a shareable read is still marked for the edge', async () => {
  const server = await serveShareable(undefined);
  try {
    assert.equal((await server.get()).headers.get('cache-control'), 'public, max-age=60, s-maxage=600');
  } finally {
    await server.close();
  }
});

test('a failing Redis is logged with the path, and none of the search or the answer', async () => {
  const lines: string[] = [];
  const log = pino({}, { write: (line: string) => void lines.push(line) });
  // What ioredis throws: the command it refused rides along on the error.
  const refused = (name: string, ...args: string[]) =>
    Promise.reject(Object.assign(new Error('OOM'), { command: { name, args } }));

  for (const store of [
    { get: (key: string) => refused('get', key), set: async () => 'OK' },
    { get: async () => null, set: (key: string, value: string) => refused('set', key, value) },
  ]) {
    const app = express();
    app.get('/search', responseCache(store, log, 60), (_request, response) => {
      response.json({ answer: 'the-answer' });
    });
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    await (await fetch(`http://127.0.0.1:${port}/search?q=typed-words`)).text();
    server.close();
  }

  assert.deepEqual(
    lines.map((line) => JSON.parse(line)).map(({ msg, path, reason }) => ({ msg, path, reason })),
    [
      { msg: 'cache read failed', path: '/search', reason: 'OOM' },
      { msg: 'cache write failed', path: '/search', reason: 'OOM' },
    ],
  );
  assert.doesNotMatch(lines.join(), /typed-words|the-answer/);
});

test('a successful write drops every stored read under the prefix, a refused one does not', async () => {
  const keys = new Set(['http:v2:/v1/catalogue/sellers/1?pincode=580030', 'http:v2:/v1/listings/public/A']);
  const purge = {
    scan: async (_cursor: string, _match: 'MATCH', pattern: string): Promise<[string, string[]]> => [
      '0',
      [...keys].filter((key) => key.startsWith(pattern.slice(0, -1))),
    ],
    del: async (...gone: string[]) => gone.forEach((key) => keys.delete(key)),
  };
  const app = express();
  app.use(forgetAfterWrite(purge, logger, '/v1/catalogue'));
  app.post('/admin/users/search', (_request, response) => void response.json([]));
  app.put('/offers', (request, response) => {
    response.status(request.query.refuse ? 403 : 204).end();
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const send = async (method: string, path: string) => {
    await fetch(`http://127.0.0.1:${address.port}${path}`, { method });
    await new Promise((resolve) => setImmediate(resolve));
  };

  try {
    await send('PUT', '/offers?refuse=1');
    // A staff search is a POST that changes nothing.
    await send('POST', '/admin/users/search');
    assert.equal(keys.size, 2);
    await send('PUT', '/offers');
    assert.deepEqual([...keys], ['http:v2:/v1/listings/public/A']);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
