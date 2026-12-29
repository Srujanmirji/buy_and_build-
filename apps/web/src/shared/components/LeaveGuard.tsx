import { useEffect } from 'react';
import { useBlocker } from 'react-router';

/**
 * Asks before typing that was not saved is lost, on the way to another page or
 * on closing the tab. `isLeaving` lets the form's own way out through, such as
 * the page it opens once saved.
 */
export function useLeaveGuard(hasUnsaved: boolean, question: string, isLeaving?: () => boolean) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsaved && currentLocation.pathname !== nextLocation.pathname && !isLeaving?.(),
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm(question)) blocker.proceed();
    else blocker.reset();
  }, [blocker, question]);

  // Closing the tab: the browser asks in its own words.
  useEffect(() => {
    if (!hasUnsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [hasUnsaved]);
}

/** The same, for a form that mounts it only while there is something to lose. */
export function LeaveGuard({ isLeaving }: { isLeaving?: () => boolean }) {
  useLeaveGuard(true, 'You have changes that are not saved. Leave without saving?', isLeaving);
  return null;
}
