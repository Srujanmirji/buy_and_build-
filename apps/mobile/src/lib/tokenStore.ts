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
  /**
   * Clears a token the server refused, unless the person has signed in again
   * while that request was out. Null is a request that sent none: nothing was
   * refused, so the app is told and whatever is stored stays.
   */
  clearRefused: (token: string | null) => Promise<void>;
  /** One listener, because there is one: the session provider. */
  onCleared: (listener: (() => void) | null) => void;
}

export function createTokenStore(backend: SecureBackend, key: string): TokenStore {
  let notifyCleared: (() => void) | null = null;

  const store: TokenStore = {
    async read() {
      // The phone can fail to read what it holds. That is nobody for now, not
      // an error that stops the app opening, and the token stays: the next
      // read may work.
      const token = await backend.getItemAsync(key).catch(() => null);
      // A blank value would send "Bearer " and look signed in until the next
      // request failed. Treat it as nobody.
      return token === null || token.trim() === '' ? null : token;
    },
    async save(token) {
      if (token.trim() === '') throw new Error('Refusing to store an empty session token.');
      await backend.setItemAsync(key, token);
    },
    async clear() {
      // A phone that will not delete can often still overwrite, and a blank
      // value reads as nobody. The app is told either way: a sign-out or a
      // refused session must never leave someone shown as signed in.
      await backend
        .deleteItemAsync(key)
        .catch(() => backend.setItemAsync(key, ''))
        .catch(() => undefined);
      notifyCleared?.();
    },
    async clearRefused(token) {
      if ((await store.read()) !== token) return;
      if (token === null) notifyCleared?.();
      else await store.clear();
    },
    onCleared(listener) {
      notifyCleared = listener;
    },
  };
  return store;
}
