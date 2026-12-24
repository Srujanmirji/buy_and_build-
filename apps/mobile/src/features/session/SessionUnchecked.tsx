import { useEffect, useState } from 'react';
import { SessionCheck } from '@/features/auth/SessionCheck';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';

/**
 * Shown where a screen needs the account and the saved sign-in could not be
 * checked: Try again, never Sign in, because nobody has been signed out. Sign
 * out is there too, so an answer that never comes right traps nobody. It
 * goes by itself once the session provider's own retry gets an answer, and
 * asks on arrival rather than waiting for that retry. `isCompact` is for above
 * the sign-in form, whose number field must stay on the first screen.
 */
export function SessionUnchecked({ isCompact = false }: { isCompact?: boolean }) {
  const { uncheckedReason, recheck, signOut } = useSession();
  const [isChecking, setIsChecking] = useState(false);

  // Once per visit: `recheck` never changes, and a failed check does not take this away.
  useEffect(() => {
    void recheck();
  }, [recheck]);

  const tryAgain = async () => {
    if (isChecking) return;
    setIsChecking(true);
    await recheck();
    setIsChecking(false);
  };

  if (!isCompact) {
    return (
      <SessionCheck
        reason={uncheckedReason}
        isChecking={isChecking}
        onTryAgain={() => void tryAgain()}
        onSignOut={() => void signOut()}
      />
    );
  }
  return (
    <ScreenState
      kind="offline"
      title="Couldn’t check your sign-in"
      message={`Your sign-in is still saved on this phone. ${uncheckedReason ?? ''}`.trim()}
      action={{ label: isChecking ? 'Checking…' : 'Try again', onPress: () => void tryAgain() }}
      secondaryAction={{ label: 'Sign out', onPress: () => void signOut() }}
    />
  );
}
