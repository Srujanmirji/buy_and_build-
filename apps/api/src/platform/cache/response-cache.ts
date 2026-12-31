import type { RequestHandler } from 'express';
import { Redis } from 'ioredis';
import type { Logger } from 'pino';

/** Bump when a cached response changes shape, so old entries are never read. */
const KEY_PREFIX = 'http:v2:';
const MAX_KEY_LENGTH = 1024;

/** Response headers that are part of the answer, so a hit must replay them. */
const KEPT_HEADERS = ['x-total-count', 'x-card-count'] as const;

interface CachedResponse {
  headers: Record<string, string>;
  body: unknown;
}

/** The two calls the cache makes, so a test can stand in for Redis. */
export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
}

/** A reply on the private network takes a millisecond or two. */
const COMMAND_TIMEOUT_MS = 250;

/**
 * A Redis client that gives up fast. A cache that queues commands while Redis
 * is away would make every request wait for it; failing at once lets the
 * request go to Postgres as if there were no cache.
 */
export function connectRedis(url: string, logger: Logger): Redis {
  const redis = new Redis(url, {
    // Railway's private network is IPv6; family 0 resolves either.
    family: 0,
    connectTimeout: 2_000,
    // A Redis that stays connected but silent would hold every cached read for
    // ever; after this the read fails and the request goes to Postgres.
    commandTimeout: COMMAND_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  redis.on('error', (error: Error) => logger.warn({ err: error }, 'redis unavailable'));
  redis.on('ready', () => void tuneAsCache(redis, logger));
  return redis;
}

/**
 * This Redis is only a short-lived cache, so it should drop the least-used
 * entries when full rather than refuse writes, and never write snapshots to
 * disk. Set on every connect: the Railway image starts Redis with no memory
 * limit and `noeviction`, and settings made at runtime are lost on restart.
 */
export const CACHE_SETTINGS: ReadonlyArray<readonly [string, string]> = [
  ['maxmemory', '256mb'],
  ['maxmemory-policy', 'allkeys-lru'],
  ['save', ''],
];

export async function tuneAsCache(redis: Pick<Redis, 'config'>, logger: Logger): Promise<void> {
  try {
    for (const [name, value] of CACHE_SETTINGS) await redis.config('SET', name, value);
  } catch (error) {
    // A Redis that refuses CONFIG still works as a cache; it just keeps its defaults.
    logger.warn({ err: error }, 'redis cache settings not applied');
  }
}

/** For routers built without a cache (tests, local development): hands the request straight on. */
export const noCache: RequestHandler = (_request, _response, next) => next();

/**
 * Serves a stored copy of a 200 JSON response for `ttlSeconds`.
 *
 * Only for routes whose response is the same for every viewer: the key is the
 * URL alone, so anything that reads the session — or could carry a phone
 * number — must never sit behind this. Without a store it does nothing, and a
 * Redis failure is logged and the request carries on uncached.
 */
/** How long a browser keeps a shareable read before asking again. */
const BROWSER_SECONDS = 60;

export function responseCache(
  store: CacheStore | undefined,
  logger: Logger,
  ttlSeconds: number,
  options: {
    /**
     * Also let browsers, and a shared cache in front if there is one, keep a
     * successful response: briefly in a browser, for `ttlSeconds` in the shared
     * cache. Only for reads that change rarely — a kept copy cannot be taken
     * back early.
     */
    shareable?: boolean;
  } = {},
): RequestHandler {
  const edgeHeader = `public, max-age=${Math.min(BROWSER_SECONDS, ttlSeconds)}, s-maxage=${ttlSeconds}`;
  // Set on success only: an error marked shareable would be served from the
  // edge long after it was fixed.
  const markShareable = (response: { statusCode: number; set(name: string, value: string): unknown }) => {
    if (options.shareable && response.statusCode === 200) response.set('Cache-Control', edgeHeader);
  };

  if (!store) {
    if (!options.shareable) return (_request, _response, next) => next();
    return (_request, response, next) => {
      const send = response.json.bind(response);
      response.json = (body: unknown) => {
        markShareable(response);
        return send(body);
      };
      next();
    };
  }

  return async (request, response, next) => {
    const key = `${KEY_PREFIX}${request.originalUrl}`;
    if (key.length > MAX_KEY_LENGTH) return next();
    // Not the key or the error whole: they carry what was searched for and the answer.
    const warn = (error: unknown, message: string) =>
      logger.warn(
        {
          path: request.originalUrl.split('?')[0],
          reason: error instanceof Error ? error.message : String(error),
        },
        message,
      );

    try {
      const hit = await store.get(key);
      if (hit !== null) {
        const cached = JSON.parse(hit) as CachedResponse;
        response.set({ ...cached.headers, 'x-cache': 'HIT' });
        markShareable(response);
        response.json(cached.body);
        return;
      }
    } catch (error) {
      warn(error, 'cache read failed');
      return next();
    }

    const send = response.json.bind(response);
    response.json = (body: unknown) => {
      if (response.statusCode === 200) {
        const cached: CachedResponse = { headers: keptHeaders(response), body };
        store
          .set(key, JSON.stringify(cached), 'EX', ttlSeconds)
          .catch((error: unknown) => warn(error, 'cache write failed'));
      }
      response.set('x-cache', 'MISS');
      markShareable(response);
      return send(body);
    };
    next();
  };
}

/**
 * Drops the stored copies of these paths (as requested, e.g. `/v1/listings/public/AB12`)
 * at once, so a take-down or pause is not served from Redis for the rest of the TTL.
 * Never throws: a Redis that is away has nothing to serve either.
 */
export async function forgetCached(
  store: { del(...keys: string[]): Promise<unknown> } | undefined,
  logger: Pick<Logger, 'warn'>,
  paths: readonly string[],
): Promise<void> {
  if (!store || paths.length === 0) return;
  try {
    await store.del(...paths.map((path) => `${KEY_PREFIX}${path}`));
  } catch (error) {
    logger.warn({ err: error, paths }, 'cache purge failed');
  }
}

/** The two calls a purge by prefix makes. */
export interface PurgeStore {
  scan(cursor: string, match: 'MATCH', pattern: string, count: 'COUNT', size: number): Promise<[string, string[]]>;
  del(...keys: string[]): Promise<unknown>;
}

/**
 * After a successful write, drops every stored read under `prefix`, whatever
 * its query string. For reads keyed by pincode, page and filters, whose keys
 * cannot be named one by one. Never throws.
 */
export function forgetAfterWrite(
  store: PurgeStore | undefined,
  logger: Pick<Logger, 'warn'>,
  prefix: string,
): RequestHandler {
  return (request, response, next) => {
    // A staff search is a POST only to keep what was typed out of the address.
    const isRead = ['GET', 'HEAD', 'OPTIONS'].includes(request.method) || request.path.endsWith('/search');
    if (store && !isRead) {
      response.once('finish', () => {
        if (response.statusCode < 300) void forgetUnder(store, logger, prefix);
      });
    }
    next();
  };
}

// ponytail: walks the whole keyspace; fine for a small short-lived cache, tag keys if it grows.
async function forgetUnder(store: PurgeStore, logger: Pick<Logger, 'warn'>, prefix: string): Promise<void> {
  try {
    let cursor = '0';
    do {
      const [next, keys] = await store.scan(cursor, 'MATCH', `${KEY_PREFIX}${prefix}*`, 'COUNT', 500);
      if (keys.length > 0) await store.del(...keys);
      cursor = next;
    } while (cursor !== '0');
  } catch (error) {
    logger.warn({ err: error, prefix }, 'cache purge failed');
  }
}

function keptHeaders(response: { getHeader(name: string): unknown }): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const name of KEPT_HEADERS) {
    const value = response.getHeader(name);
    if (value !== undefined) kept[name] = String(value);
  }
  return kept;
}
