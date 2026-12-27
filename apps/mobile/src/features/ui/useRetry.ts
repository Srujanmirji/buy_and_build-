import { useState } from 'react';
import { useIsFetching } from '@tanstack/react-query';

/**
 * For "Try again": `isRetrying` from the tap until the app has nothing left to ask for,
 * so a retry that fails again still shows it was tried.
 * ponytail: any reload in the app counts, not only this page's; give it query keys if a slow one ever holds a button.
 */
export function useRetry() {
  const [isTried, setTried] = useState(false);
  const isAsking = useIsFetching() > 0;
  // Asked and answered: a later reload the person did not start leaves the button alone.
  const [wasAsking, setWasAsking] = useState(isAsking);
  if (wasAsking !== isAsking) {
    setWasAsking(isAsking);
    if (!isAsking) setTried(false);
  }
  const retry = (ask: () => void) => {
    setTried(true);
    ask();
  };
  return { isRetrying: isTried && isAsking, retry };
}
