import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SecureBackend } from '../../lib/tokenStore.ts';
import { addItem, claimList, writeList, EMPTY_LIST } from './materialList.ts';
import { createMaterialListStore } from './materialListStore.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function phone(held: Record<string, string> = {}) {
  const values = new Map(Object.entries(held));
  const backend: SecureBackend = {
    getItemAsync: async (key) => {
      await settle();
      return values.get(key) ?? null;
    },
    setItemAsync: async (key, value) => void values.set(key, value),
    deleteItemAsync: async (key) => void values.delete(key),
  };
  return { values, backend };
}

const HELD = writeList(addItem(EMPTY_LIST, 'SAVED'));
const codes = (store: ReturnType<typeof createMaterialListStore>) =>
  store.snapshot()?.items.map(([code]) => code);

test('nothing is known until the phone has been read', async () => {
  const store = createMaterialListStore(phone({ key: HELD }).backend, 'key');
  assert.equal(store.snapshot(), null);
  let told = 0;
  store.subscribe(() => (told += 1));
  await settle();
  await settle();
  assert.deepEqual(codes(store), ['SAVED']);
  assert.equal(told, 1);
});

test('a tap before the first read does not lose the saved list', async () => {
  const { backend, values } = phone({ key: HELD });
  const store = createMaterialListStore(backend, 'key');
  await store.change((list) => addItem(list, 'NEW'));
  assert.deepEqual(codes(store), ['SAVED', 'NEW']);
  assert.match(values.get('key') ?? '', /SAVED.*NEW/);
});

test('once read, a change shows at once, and the same list is the same object', async () => {
  const store = createMaterialListStore(phone().backend, 'key');
  await store.change((list) => list);
  const before = store.snapshot();
  void store.change((list) => list);
  assert.equal(store.snapshot(), before);
  void store.change((list) => addItem(list, 'A'));
  assert.deepEqual(codes(store), ['A']);
});

test('clear beats a save still running, and leaves nothing on the phone', async () => {
  const { backend, values } = phone({ key: writeList(claimList(addItem(EMPTY_LIST, 'A'), 'me')) });
  const slow: SecureBackend = {
    ...backend,
    setItemAsync: async (key, value) => settle().then(() => backend.setItemAsync(key, value)),
  };
  const store = createMaterialListStore(slow, 'key');
  const added = store.change((list) => addItem(list, 'B'));
  const cleared = store.clear();
  await Promise.all([added, cleared]);
  assert.equal(values.has('key'), false);
  assert.deepEqual(codes(store), []);
});

test('a phone that cannot read, write or delete does not crash', async () => {
  const fail = async () => {
    throw new Error('locked');
  };
  const store = createMaterialListStore(
    { getItemAsync: fail, setItemAsync: fail, deleteItemAsync: fail },
    'key',
  );
  await store.change((list) => addItem(list, 'A'));
  assert.deepEqual(codes(store), ['A']);
  await store.clear();
  assert.deepEqual(codes(store), []);
});
