import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { type CacheStore, responseCache } from '../../../platform/cache/response-cache.js';
import { createProjectsRouter } from './projects.routes.js';

const MEDIA_ID = '11111111-1111-4111-8111-111111111111';

/**
 * The Redis cache stores a response by URL and replays it to whoever asks next, so it
 * must sit on the three public reads and on nothing that reads the session.
 */
test('public project reads are cached; the signed-in routes and the media route never are', async () => {
  const entries = new Map<string, string>();
  const store: CacheStore = {
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => entries.set(key, value),
  };
  const calls: string[] = [];
  const projects = {
    search: async () => {
      calls.push('search');
      return { items: [], total: 0 };
    },
    publicProject: async (code: string) => {
      calls.push(`project:${code}`);
      return { projectCode: code };
    },
    listBuilders: async (filters: unknown) => {
      calls.push(`builders:${JSON.stringify(filters)}`);
      return { items: [], total: 0 };
    },
    builderPage: async (slug: string) => {
      calls.push(`builder:${slug}`);
      return { slug };
    },
    listMine: async (userId: string) => {
      calls.push(`mine:${userId}`);
      return { items: [], owner: userId };
    },
    // Reads the session when there is one, so it must never be cached.
    mediaFile: async (_id: string, viewer: { id: string } | null) => {
      calls.push(`media:${viewer?.id ?? null}`);
      return { contentType: 'image/png', sizeBytes: 1, stream: Readable.from([Buffer.from('x')]) };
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
    undefined, // trades
    undefined, // observability
    undefined, // admin
    undefined, // premium
    undefined, // reveals
    undefined, // seller
    undefined, // support
    undefined, // delivery
    undefined, // agent applications
    undefined, // services
    createProjectsRouter(projects as never, identity as never, responseCache(store, logger, 60)),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/projects`;
  const as = (user: string) => ({ headers: { authorization: `Bearer ${user}` } });
  const cacheState = async (response: Response) => {
    await response.arrayBuffer();
    return response.headers.get('x-cache');
  };

  try {
    // The four public reads: a miss, then a hit that never reaches the service again.
    for (const path of ['/search?city=pune', '/public/PRJ-1', '/builders?q=acme&verified=true&limit=500', '/builders/acme']) {
      assert.equal(await cacheState(await fetch(base + path)), 'MISS', path);
      assert.equal(await cacheState(await fetch(base + path)), 'HIT', path);
    }

    // A signed-in route must give each user their own answer, never a stored one.
    const first = await fetch(`${base}/mine`, as('user-a'));
    assert.equal(first.headers.get('x-cache'), null);
    assert.deepEqual(await first.json(), { items: [], owner: 'user-a' });
    const second = await fetch(`${base}/mine`, as('user-a'));
    assert.equal(second.headers.get('x-cache'), null);
    await second.arrayBuffer();
    const other = await fetch(`${base}/mine`, as('user-b'));
    assert.equal(other.headers.get('x-cache'), null);
    assert.deepEqual(await other.json(), { items: [], owner: 'user-b' });

    // The media route reads the session when there is one.
    assert.equal(await cacheState(await fetch(`${base}/media/${MEDIA_ID}`, as('user-a'))), null);
    assert.equal(await cacheState(await fetch(`${base}/media/${MEDIA_ID}`, as('user-a'))), null);

    assert.deepEqual(calls, [
      'search',
      'project:PRJ-1',
      // Filters are cleaned before the service sees them: the limit is capped at 60.
      `builders:${JSON.stringify({ q: 'acme', verifiedOnly: true, limit: 60, offset: 0 })}`,
      'builder:acme',
      'mine:user-a',
      'mine:user-a',
      'mine:user-b',
      'media:user-a',
      'media:user-a',
    ]);
    assert.deepEqual(
      [...entries.keys()].sort(),
      [
        'http:v2:/v1/projects/builders/acme',
        'http:v2:/v1/projects/builders?q=acme&verified=true&limit=500',
        'http:v2:/v1/projects/public/PRJ-1',
        'http:v2:/v1/projects/search?city=pune',
      ],
    );
  } finally {
    server.close();
    await once(server, 'close');
  }
});
