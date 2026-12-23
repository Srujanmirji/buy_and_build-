import { useState } from 'react';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';

/**
 * Shown where a screen needs the account and the saved sign-in could not be
 * checked: Try again, never Sign in, because nobody has been signed out. It
 * goes by itself once the session provider's own retry gets an answer.
 */
export function SessionUnchecked() {
  const { uncheckedReason, recheck } = useSession();
  const [isChecking, setIsChecking] = useState(false);

  const tryAgain = async () => {
    if (isChecking) return;
    setIsChecking(true);
    await recheck();
    setIsChecking(false);
  };

  return (
    <ScreenState
      kind="offline"
      title="Couldn’t check your sign-in"
      message={`Your sign-in is still saved on this phone. ${uncheckedReason ?? ''}`.trim()}
      action={{ label: isChecking ? 'Checking…' : 'Try again', onPress: () => void tryAgain() }}
    />
  );
}
