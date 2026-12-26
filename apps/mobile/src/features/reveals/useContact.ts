import { useEffect, useState } from 'react';
import { router, usePathname } from 'expo-router';
import { useSession } from '@/lib/sessionContext';
import { contactState, type SubjectType } from './contactState';
import { useContactReveals, useRevealContact } from './useReveals';

/**
 * One home's or business's number: whether it can be asked for, and the answer
 * once it has been.
 *
 * The number is asked for, never preloaded. It arrives in the response to the
 * reveal and lives in this hook's state until the screen closes: not in the
 * listing, not in a cache, not on disk. That is the contact-gating rule: a
 * locked number is absent from everything the app holds, not hidden in it.
 */
export function useContact(
  subjectType: SubjectType,
  subjectCode: string,
  /** The caller's sheet has the signed-out step. Without it, asking goes straight to sign-in. */
  hasSignInStep = subjectType === 'listing',
) {
  const { user, isRestoring, uncheckedReason, recheck } = useSession();
  const path = usePathname();
  const summary = useContactReveals(user?.id ?? null);
  const request = useRevealContact();
  const { reset } = request;
  const [isOpen, setOpen] = useState(false);
  const [isRetrying, setRetrying] = useState(false);

  // The number was given to the person who asked, for this subject. A sign-out
  // or another subject drops it rather than leaving it on screen.
  useEffect(() => reset, [reset, user?.id, subjectType, subjectCode]);

  const state = contactState({
    isSignedIn: user !== null,
    isRestoring,
    isUnchecked: uncheckedReason !== null,
    summary: summary.data,
    hasError: summary.isError,
    subjectType,
    subjectCode,
  });

  const signIn = () => {
    setOpen(false);
    router.push(`/auth?next=${encodeURIComponent(path)}`);
  };

  return {
    state,
    revealed: user !== null ? request.data : undefined,
    error: request.error,
    isRevealing: request.isPending,
    /** Whether the sheet that says what a reveal costs and shares is up. */
    isOpen,
    // Signed out, this is the moment people sign in; it comes back here after.
    open: () => (state.kind === 'signed_out' && !hasSignInStep ? signIn() : setOpen(true)),
    signIn,
    close: () => setOpen(false),
    reveal: () => request.mutate({ subjectType, subjectCode }),
    retry: () => {
      setRetrying(true);
      void (uncheckedReason === null ? summary.refetch() : recheck()).finally(() => setRetrying(false));
    },
    isRetrying,
  };
}

export type Contact = ReturnType<typeof useContact>;
