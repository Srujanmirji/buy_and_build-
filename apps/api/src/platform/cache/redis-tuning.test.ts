import assert from 'node:assert/strict';
import test from 'node:test';

import { CACHE_SETTINGS, tuneAsCache } from './response-cache.js';

const logger = () => {
  const warned: unknown[] = [];
  return { warned, log: { warn: (...args: unknown[]) => void warned.push(args) } as never };
};

test('the cache Redis gets a memory limit, LRU eviction and no snapshots', async () => {
  const sent: string[][] = [];
  const { log } = logger();
  await tuneAsCache({ config: (async (...args: string[]) => void sent.push(args)) as never }, log);
  assert.deepEqual(
    sent,
    CACHE_SETTINGS.map(([name, value]) => ['SET', name, value]),
  );
  assert.deepEqual(Object.fromEntries(CACHE_SETTINGS), {
    maxmemory: '256mb',
    'maxmemory-policy': 'allkeys-lru',
    save: '',
  });
});

test('a Redis that refuses CONFIG is logged, not fatal', async () => {
  const { warned, log } = logger();
  await tuneAsCache(
    {
      config: (async () => {
        throw new Error('NOPERM');
      }) as never,
    },
    log,
  );
  assert.equal(warned.length, 1);
});
