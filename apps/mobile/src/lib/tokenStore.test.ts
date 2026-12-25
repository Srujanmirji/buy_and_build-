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

test('a refused token is forgotten, but not one saved by signing in again meanwhile', async () => {
  const kept = new Map<string, string>();
  const store = createTokenStore(
    {
      getItemAsync: (key) => Promise.resolve(kept.get(key) ?? null),
      setItemAsync: (key, value) => Promise.resolve(void kept.set(key, value)),
      deleteItemAsync: (key) => Promise.resolve(void kept.delete(key)),
    },
    'token',
  );

  await store.save('new');
  await store.clearRefused('old');
  assert.equal(await store.read(), 'new');

  await store.clearRefused('new');
  assert.equal(await store.read(), null);
});

/** A phone whose Keystore refuses to read what it still holds. */
function unreadableBackend() {
  const backend = memoryBackend();
  return {
    ...backend,
    getItemAsync: () => Promise.reject(new Error('Could not decrypt the value')),
  };
}

test('a sign-in the phone cannot read is nobody, and is not deleted', async () => {
  const backend = unreadableBackend();
  const store = createTokenStore(backend, 'session');
  await store.save('tok_123');

  assert.equal(await store.read(), null);
  assert.equal(backend.items.get('session'), 'tok_123');
});

test('a request refused for having no token tells the app, but keeps a sign-in that could not be read', async () => {
  const backend = unreadableBackend();
  const store = createTokenStore(backend, 'session');
  let cleared = 0;
  store.onCleared(() => (cleared += 1));
  await store.save('tok_123');

  await store.clearRefused(null);

  assert.equal(cleared, 1);
  assert.equal(backend.items.get('session'), 'tok_123');
});

test('a token the phone will not delete still reads as nobody, and the app is told', async () => {
  const backend = memoryBackend();
  const store = createTokenStore({ ...backend, deleteItemAsync: () => Promise.reject(new Error('Keychain busy')) }, 'session');
  let cleared = 0;
  store.onCleared(() => (cleared += 1));
  await store.save('tok_123');

  await store.clear();

  assert.equal(await store.read(), null);
  assert.equal(cleared, 1);
});

test('a phone whose secure storage refuses everything still signs out on screen', async () => {
  const refuse = () => Promise.reject(new Error('Keychain unavailable'));
  const store = createTokenStore({ getItemAsync: refuse, setItemAsync: refuse, deleteItemAsync: refuse }, 'session');
  let cleared = 0;
  store.onCleared(() => (cleared += 1));

  await store.clear();

  assert.equal(cleared, 1);
});
