import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_RECENT,
  createRecentStore,
  parseRecent,
  isStillWaiting,
  recentRows,
} from './recentStore.ts';

const phone = () => {
  const held = new Map<string, string>();
  return {
    held,
    getItemAsync: async (key: string) => held.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void held.set(key, value),
    deleteItemAsync: async (key: string) => void held.delete(key),
  };
};

test('the newest view is first, once, and only a code and a time are kept', async () => {
  const backend = phone();
  const store = createRecentStore(backend, 'recent');
  await store.add('PROP-1', 1);
  await store.add('PROP-2', 2);
  await store.add('PROP-1', 3);
  assert.deepEqual(await store.read(), ['PROP-1', 'PROP-2']);
  assert.equal(backend.held.get('recent'), '[{"code":"PROP-1","at":3},{"code":"PROP-2","at":2}]');
});

test('the list is capped', async () => {
  const store = createRecentStore(phone(), 'recent');
  for (let n = 0; n < MAX_RECENT + 3; n += 1) await store.add(`PROP-${n}`, n);
  const codes = await store.read();
  assert.equal(codes.length, MAX_RECENT);
  assert.equal(codes[0], `PROP-${MAX_RECENT + 2}`);
});

test('two views at once both stay, and clearing after them leaves nothing', async () => {
  const backend = phone();
  const store = createRecentStore(backend, 'recent');
  await Promise.all([store.add('A', 1), store.add('B', 2)]);
  assert.deepEqual(await store.read(), ['B', 'A']);
  await Promise.all([store.add('C', 3), store.clear()]);
  assert.deepEqual(await store.read(), []);
  assert.equal(backend.held.size, 0);
});

test('junk, or a phone that cannot read, counts as nothing viewed', async () => {
  assert.deepEqual(parseRecent('nonsense'), []);
  assert.deepEqual(parseRecent('[{"code":"../x","at":1},{"code":"OK","at":"no"},7,null]'), []);
  const store = createRecentStore(
    { ...phone(), getItemAsync: () => Promise.reject(new Error('locked')) },
    'recent',
  );
  assert.deepEqual(await store.read(), []);
});

test('one large card, one pair, then rows; large cards only when two columns would break words', () => {
  assert.deepEqual(recentRows([1, 2, 3, 4, 5], false), [
    { kind: 'large', items: [1] },
    { kind: 'pair', items: [2, 3] },
    { kind: 'row', items: [4] },
    { kind: 'row', items: [5] },
  ]);
  assert.deepEqual(recentRows([1, 2], false), [
    { kind: 'large', items: [1] },
    { kind: 'row', items: [2] },
  ]);
  assert.deepEqual(
    recentRows([1, 2, 3], true).map((row) => row.kind),
    ['large', 'row', 'row'],
  );
});

test('the list waits only while it has nothing to show', () => {
  assert.equal(isStillWaiting(undefined, false, 0), true);
  assert.equal(isStillWaiting(['A'], true, 0), true);
  assert.equal(isStillWaiting(['A', 'B'], true, 1), false);
  assert.equal(isStillWaiting([], false, 0), false);
});
