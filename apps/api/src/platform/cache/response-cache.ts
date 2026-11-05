import type { RequestHandler } from 'express';
import { Redis } from 'ioredis';
import type { Logger } from 'pino';

/** Bump when a cached response changes shape, so old entries are never read. */
const KEY_PREFIX = 'http:v1:';
const MAX_KEY_LENGTH = 1024;

/** The two calls the cache makes, so a test can stand in for Redis. */
export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
}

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

/**
 * Serves a stored copy of a 200 JSON response for `ttlSeconds`.
 *
 * Only for routes whose response is the same for every viewer: the key is the
 * URL alone, so anything that reads the session — or could carry a phone
 * number — must never sit behind this. Without a store it does nothing, and a
 * Redis failure is logged and the request carries on uncached.
 */
export function responseCache(
  store: CacheStore | undefined,
  logger: Logger,
  ttlSeconds: number,
): RequestHandler {
  if (!store) return (_request, _response, next) => next();

  return async (request, response, next) => {
    const key = `${KEY_PREFIX}${request.originalUrl}`;
    if (key.length > MAX_KEY_LENGTH) return next();

    try {
      const hit = await store.get(key);
      if (hit !== null) {
        response.set('x-cache', 'HIT').type('application/json').send(hit);
        return;
      }
    } catch (error) {
      logger.warn({ err: error, key }, 'cache read failed');
      return next();
    }

    const send = response.json.bind(response);
    response.json = (body: unknown) => {
      if (response.statusCode === 200) {
        store
          .set(key, JSON.stringify(body), 'EX', ttlSeconds)
          .catch((error: unknown) => logger.warn({ err: error, key }, 'cache write failed'));
      }
      response.set('x-cache', 'MISS');
      return send(body);
    };
    next();
  };
}
