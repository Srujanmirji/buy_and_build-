/**
 * Keeping the picked codes on the phone. `useCompare.ts` hands this the secure
 * store (the one store the app ships); the tests hand it a Map.
 */
import type { SecureBackend } from '../../../lib/tokenStore.ts';
import { parsePicks } from './compareModel.ts';

export function createPicksStore(backend: SecureBackend, key: string) {
  return {
    /** A phone that cannot read what it holds has, for now, nothing picked. */
    read: async (): Promise<string[]> =>
      parsePicks(await backend.getItemAsync(key).catch(() => null)),
    save: (picks: readonly string[]): Promise<void> =>
      backend.setItemAsync(key, JSON.stringify(picks)),
    // A phone that will not delete can often still overwrite, as with the session token.
    clear: (): Promise<void> =>
      backend.deleteItemAsync(key).catch(() => backend.setItemAsync(key, '')),
  };
}
