/**
 * Keeping the session token, apart from where it is kept.
 *
 * `session.ts` hands this the Keychain (expo-secure-store); the tests hand it a
 * Map. The rules live here so they can be checked without a phone: a blank
 * value is not a session, and throwing the token away tells the app.
 */
export interface SecureBackend {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

export interface TokenStore {
  read: () => Promise<string | null>;
  save: (token: string) => Promise<void>;
  clear: () => Promise<void>;
  /** Clears a token the server refused, unless the person has signed in again while that request was out. */
  clearRefused: (token: string | null) => Promise<void>;
  /** One listener, because there is one: the session provider. */
  onCleared: (listener: (() => void) | null) => void;
}

export function createTokenStore(backend: SecureBackend, key: string): TokenStore {
  let notifyCleared: (() => void) | null = null;

  const store: TokenStore = {
    async read() {
      const token = await backend.getItemAsync(key);
      // A blank value would send "Bearer " and look signed in until the next
      // request failed. Treat it as nobody.
      return token === null || token.trim() === '' ? null : token;
    },
    async save(token) {
      if (token.trim() === '') throw new Error('Refusing to store an empty session token.');
      await backend.setItemAsync(key, token);
    },
    async clear() {
      await backend.deleteItemAsync(key);
      notifyCleared?.();
    },
    async clearRefused(token) {
      if ((await store.read()) === token) await store.clear();
    },
    onCleared(listener) {
      notifyCleared = listener;
    },
  };
  return store;
}
