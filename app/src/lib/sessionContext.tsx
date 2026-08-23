import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { zSessionUser } from '@buybuild/contracts/schemas';
import type { SessionUser } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from './api';
import { clearSessionToken, readSessionToken, saveSessionToken } from './session';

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
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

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

  const signOut = useCallback(async () => {
    await clearSessionToken();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, isRestoring, signIn, signOut }),
    [user, isRestoring, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);

  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
