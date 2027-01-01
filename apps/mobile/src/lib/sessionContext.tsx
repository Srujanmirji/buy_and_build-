import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { zSessionUser } from '@buybuild/contracts/schemas';
import type { SessionUser } from '@buybuild/contracts/types';
import { PICKS_KEY, picksStore } from '@/features/estate/compare/comparePicks';
import { recentStore } from '@/features/estate/recent/recentHomes';
import { claimList } from '@/features/marketplace/materialList';
import { materialListStore } from '@/features/marketplace/useMaterialList';
import { removePushDevice } from '@/features/notifications/notifications.client';
import { signOutInOrder, within } from '@/features/notifications/push';
import { REMOVE_WAIT_MS, tokenToRemove } from '@/features/notifications/pushDevice';
import { requirementDraft } from '@/features/requirements/requirementDraft';
import { listingDraft } from '@/features/trades/listingDraft';
import { apiRequest, parsedWith } from './api';
import {
  clearSessionToken,
  onSessionCleared,
  readSessionToken,
  saveSessionToken,
} from './session';
import { outcomeOfFailedCheck } from './sessionCheck';

/** How long to wait before asking about an unchecked session again by itself. */
const RECHECK_MS = 15_000;

/** A guest's materials list becomes theirs; one left by somebody else is dropped. */
const claimMaterialList = (userId: string) => void materialListStore.change((list) => claimList(list, userId));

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
  /**
   * Why the saved sign-in could not be checked (no signal, a server
   * restarting), or null. While it is set `user` is null but nobody has been
   * signed out: screens say so and offer Try again, not Sign in.
   */
  uncheckedReason: string | null;
  /** Asks the server about the saved sign-in again. */
  recheck: () => Promise<void>;
  signIn: (token: string, user: SessionUser) => Promise<void>;
  /**
   * The same person, newly changed — finishing onboarding, editing a profile.
   * Separate from `signIn` because no token changes hands.
   */
  setUser: (user: SessionUser) => void;
  signOut: () => Promise<void>;
  /**
   * Counts explicit sign-outs (account deletion signs out too), so what is
   * kept in memory elsewhere, like the cart, can forget the person. A 401
   * alone doesn't count: signing back in as the same person keeps it.
   */
  signOutCount: number;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  // An object, so the same reason twice still starts the next wait.
  const [unchecked, setUnchecked] = useState<{ reason: string } | null>(null);
  /** Counts checks, sign-ins and sign-outs: an answer that arrives after a newer one is dropped. */
  const latest = useRef(0);
  const [signOutCount, setSignOutCount] = useState(0);
  const queryClient = useQueryClient();

  /**
   * Signed out means nothing of theirs stays in memory: profile, reveal
   * history, orders. The next person on this phone starts from an empty cache,
   * with none of the homes this one viewed or picked to compare. Every way a
   * session ends comes through here, a refused token included.
   */
  const endSession = useCallback(() => {
    latest.current += 1;
    void recentStore.clear().catch(() => undefined);
    void picksStore.clear().catch(() => undefined);
    void listingDraft.clear().catch(() => undefined);
    void requirementDraft.clear().catch(() => undefined);
    queryClient.clear();
    // A read racing the delete must not bring the old picks back.
    queryClient.setQueryData(PICKS_KEY, []);
    setUser(null);
    setUnchecked(null);
    setIsRestoring(false);
  }, [queryClient]);

  /**
   * A refused session anywhere signs the user out here too.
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

  const recheck = useCallback(async () => {
    latest.current += 1;
    const run = latest.current;
    const settle = (found: SessionUser | null, reason: string | null) => {
      if (run !== latest.current) return;
      if (found) claimMaterialList(found.id);
      setUser(found);
      setUnchecked(reason === null ? null : { reason });
      setIsRestoring(false);
    };

    const token = await readSessionToken();
    if (!token) return settle(null, null);

    try {
      // The server is the authority on whether the token still works. Its refusal
      // clears it inside apiRequest; anything else — no signal, a server
      // restarting — leaves it alone, because an unreachable server is not
      // evidence that a session ended.
      const found = await apiRequest('/v1/auth/me', parsedWith(zSessionUser), {
        fallbackError: 'Could not check your sign-in.',
      });
      settle(found, null);
    } catch (cause) {
      const outcome = outcomeOfFailedCheck(cause);
      settle(null, outcome.kind === 'unchecked' ? outcome.reason : null);
    }
  }, []);

  useEffect(() => {
    void recheck();
  }, [recheck]);

  // An unchecked session is asked about again by itself: soon, and as the app comes back to the front.
  useEffect(() => {
    if (unchecked === null) return;
    const timer = setTimeout(() => void recheck(), RECHECK_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recheck();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [unchecked, recheck]);

  const signIn = useCallback(async (token: string, signedIn: SessionUser) => {
    await saveSessionToken(token).catch((cause: unknown) => {
      // The Keychain's own words are for developers.
      throw new Error('Could not save your sign-in on this phone. Try again.', { cause });
    });
    latest.current += 1;
    claimMaterialList(signedIn.id);
    setUser(signedIn);
    setUnchecked(null);
    setIsRestoring(false);
  }, []);

  /**
   * Revoked on the server, not just forgotten on the phone.
   *
   * Deleting the token locally leaves it working for anyone who has a copy of
   * it — which is exactly the bug the website shipped with, where signing out
   * navigated away and pressing back put you straight back in. If the request
   * cannot be made the token still goes: a phone with no signal must be able
   * to sign out, and the session expires on its own.
   *
   * This phone's push token is removed first, while the session can still say
   * whose it is, so the next person on the phone gets none of their pushes.
   */
  const signOut = useCallback(async () => {
    // Bounded: with a stalled connection the phone still signs out. The token
    // then stays registered to this account until it is replaced (N1's limit).
    const token = await within(tokenToRemove(), REMOVE_WAIT_MS).catch(() => null);
    await signOutInOrder({
      token,
      removeDevice: (pushToken) => within(removePushDevice(pushToken), REMOVE_WAIT_MS),
      logout: async () => {
        await within(apiRequest('/v1/auth/logout', () => null, { method: 'POST' }), REMOVE_WAIT_MS);
      },
      clear: clearSessionToken,
    });
    // Not in endSession: an expired session must not cost anyone their list.
    void materialListStore.clear();
    endSession();
    setSignOutCount((count) => count + 1);
  }, [endSession]);

  const value = useMemo(
    () => ({
      user,
      isRestoring,
      uncheckedReason: unchecked?.reason ?? null,
      recheck,
      signIn,
      setUser,
      signOut,
      signOutCount,
    }),
    [user, isRestoring, unchecked, recheck, signIn, signOut, signOutCount],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);

  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
