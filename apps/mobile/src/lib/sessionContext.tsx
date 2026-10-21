import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { zSessionUser } from '@buybuild/contracts/schemas';
import type { SessionUser } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from './api';
import {
  clearSessionToken,
  onSessionCleared,
  readSessionToken,
  saveSessionToken,
} from './session';

/**
 * Who is signed in, for the whole app.
 *
 * The token itself lives in the Keychain and nothing outside `lib/session.ts`
 * touches it. This holds only what screens actually need — the person — and
 * the two actions that change it.
 *
 * `isRestoring` matters more than it looks: on launch the token is read from
 * the Keychain asynchronously, so for a moment nobody is signed in even when
 * somebody is. A guard that redirects during that moment throws every
 * returning user back to sign-in, which is a bug the website has already had.
 */
interface SessionValue {
  user: SessionUser | null;
  isRestoring: boolean;
  signIn: (token: string, user: SessionUser) => Promise<void>;
  /**
   * The same person, newly changed — finishing onboarding, editing a profile.
   * Separate from `signIn` because no token changes hands.
   */
  setUser: (user: SessionUser) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const queryClient = useQueryClient();

  /**
   * Signed out means nothing of theirs stays in memory: profile, reveal
   * history, orders. The next person on this phone starts from an empty cache.
   */
  const endSession = useCallback(() => {
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  /**
   * A 401 anywhere signs the user out here too.
   *
   * `apiRequest` deletes the token the moment the server refuses it, and
   * before this the person on screen stayed signed in against a token that no
   * longer existed — an account page rendering their name over requests that
   * all failed. Signing out is now one event, wherever it starts.
   */
  useEffect(() => {
    onSessionCleared(endSession);
    return () => onSessionCleared(null);
  }, [endSession]);

  useEffect(() => {
    let isCurrent = true;

    const restore = async () => {
      const token = await readSessionToken();

      if (!token) {
        if (isCurrent) setIsRestoring(false);
        return;
      }

      try {
        // The server is the authority on whether the token still works. A 401
        // clears it inside apiRequest; anything else — no signal, a server
        // restarting — leaves it alone, because an unreachable server is not
        // evidence that a session ended.
        const found = await apiRequest('/v1/auth/me', parsedWith(zSessionUser), {
          fallbackError: 'Could not check your session.',
        });
        if (isCurrent) setUser(found);
      } catch {
        if (isCurrent) setUser(null);
      } finally {
        if (isCurrent) setIsRestoring(false);
      }
    };

    void restore();

    return () => {
      isCurrent = false;
    };
  }, []);

  const signIn = useCallback(async (token: string, signedIn: SessionUser) => {
    await saveSessionToken(token);
    setUser(signedIn);
  }, []);

  /**
   * Revoked on the server, not just forgotten on the phone.
   *
   * Deleting the token locally leaves it working for anyone who has a copy of
   * it — which is exactly the bug the website shipped with, where signing out
   * navigated away and pressing back put you straight back in. If the request
   * cannot be made the token still goes: a phone with no signal must be able
   * to sign out, and the session expires on its own.
   */
  const signOut = useCallback(async () => {
    try {
      await apiRequest('/v1/auth/logout', () => null, { method: 'POST' });
    } catch {
      // Already refused, or unreachable. Either way, stop holding it.
    }

    await clearSessionToken();
    endSession();
  }, [endSession]);

  const value = useMemo(
    () => ({ user, isRestoring, signIn, setUser, signOut }),
    [user, isRestoring, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);

  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
