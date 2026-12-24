import type { SecureBackend } from '../../lib/tokenStore.ts';

const SEEN = 'buybuild.welcome.seen';

/**
 * Whether to show the welcome screen: once, to someone new. A phone with a
 * saved sign-in has met the app already, and one that cannot be read must not
 * be greeted at every launch.
 */
export function createFirstOpen(
  backend: Pick<SecureBackend, 'getItemAsync' | 'setItemAsync'>,
  readSessionToken: () => Promise<string | null>,
) {
  return {
    async isFirstOpen(): Promise<boolean> {
      try {
        return (await backend.getItemAsync(SEEN)) === null && (await readSessionToken()) === null;
      } catch {
        return false;
      }
    },
    /** Unsaved, it only means the welcome shows once more. */
    markSeen: () => backend.setItemAsync(SEEN, 'yes').catch(() => {}),
  };
}
