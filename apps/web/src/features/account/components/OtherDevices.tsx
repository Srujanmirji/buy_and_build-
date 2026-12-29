import { useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { signOutOtherDevices } from '../other-devices.api';

/** Asks nothing first: signing in again undoes it. */
export function OtherDevices() {
  const [isBusy, setIsBusy] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState('');

  const signOutOthers = async () => {
    setIsBusy(true);
    setIsDone(false);
    setError('');
    try {
      await signOutOtherDevices();
      setIsDone(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not sign out your other devices. Please try again.',
      );
    }
    setIsBusy(false);
  };

  return (
    <section aria-labelledby="other-devices-heading">
      <h2 id="other-devices-heading" className="font-heading text-lg font-black text-on-surface">
        Other devices
      </h2>
      <p className="mt-1 max-w-prose text-sm text-on-surface-variant">
        Use this if you lost a phone or signed in on a shared computer. You stay signed in here.
      </p>
      <Button
        type="button"
        variant="outline"
        className="mt-3"
        isLoading={isBusy}
        onClick={() => void signOutOthers()}
      >
        Sign out of other devices
      </Button>
      {/* Always there, so that what is put in it is announced. */}
      <p role="status" className="mt-2 text-sm font-bold text-on-surface">
        {isDone ? 'Signed out everywhere else.' : ''}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-error">
          {error}
        </p>
      )}
    </section>
  );
}
