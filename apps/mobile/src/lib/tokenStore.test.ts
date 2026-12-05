import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTokenStore, type SecureBackend } from './tokenStore.ts';

/** Stands in for the Keychain. */
function memoryBackend(): SecureBackend & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key) => items.get(key) ?? null,
    setItemAsync: async (key, value) => void items.set(key, value),
    deleteItemAsync: async (key) => void items.delete(key),
  };
}

test('a saved token is read back from secure storage', async () => {
  const backend = memoryBackend();
  const store = createTokenStore(backend, 'session');

  assert.equal(await store.read(), null);
  await store.save('tok_123');
  assert.equal(backend.items.get('session'), 'tok_123');
  assert.equal(await store.read(), 'tok_123');
});

test('signing out deletes the token and tells the app', async () => {
  const backend = memoryBackend();
  const store = createTokenStore(backend, 'session');
  let cleared = 0;
  store.onCleared(() => (cleared += 1));

  await store.save('tok_123');
  await store.clear();

  assert.equal(await store.read(), null);
  assert.equal(backend.items.has('session'), false);
  assert.equal(cleared, 1);
});

test('clearing with no listener, or with nothing stored, does not throw', async () => {
  const store = createTokenStore(memoryBackend(), 'session');
  store.onCleared(null);
  await store.clear();
  assert.equal(await store.read(), null);
});

test('a blank token is never stored and never read as a session', async () => {
  const backend = memoryBackend();
  const store = createTokenStore(backend, 'session');

  await assert.rejects(() => store.save('  '));
  backend.items.set('session', '');
  assert.equal(await store.read(), null);
});
