import { useCallback, useEffect, useRef, useState } from 'react';
import { setStaffSignInPrompt } from '../../shared/api/api-origin';
import { SignInDialog } from '../../shared/components/SignInDialog';
import {
  ADMIN_ACTIVITY_KEY,
  endIdleSession,
  getSession,
  useRefusedUserId,
} from '../../shared/stores/session.store';

const IDLE_LIMIT_MS = 30 * 60_000;
const CHECK_EVERY_MS = 30_000;
/** How often use is written down, so that a moving pointer is not a stream of writes. */
const STAMP_EVERY_MS = 5_000;
const USE_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/** Looks after the staff session while the admin area is open. */
export function StaffSessionWatch() {
  useIdleSignOut();
  return <ConfirmItIsYou />;
}

/** Asks for a new sign-in code, over the page, when a change needs a recent one. */
function ConfirmItIsYou() {
  const [ask, setAsk] = useState<{ count: number; phone: string; isOpen: boolean } | null>(null);
  const waiting = useRef<{ userId: string; answer: (isSamePerson: boolean) => void } | null>(null);
  const refused = useRefusedUserId();
  useFocusReturn(ask?.isOpen ?? false);

  const finish = useCallback((hasSignedIn: boolean) => {
    const asked = waiting.current;
    if (!asked) return;
    waiting.current = null;
    // Someone else signing in does not send the first person's change.
    asked.answer(hasSignedIn && getSession()?.user.id === asked.userId);
    setAsk((current) => current && { ...current, isOpen: false });
  }, []);

  useEffect(() => {
    let count = 0;
    const unregister = setStaffSignInPrompt(
      () =>
        new Promise<boolean>((answer) => {
          const user = getSession()?.user;
          if (!user) return answer(false);
          waiting.current = { userId: user.id, answer };
          setAsk({ count: ++count, phone: user.phone, isOpen: true });
        }),
    );
    return () => {
      unregister();
      finish(false);
    };
  }, [finish]);

  // A session that ends meanwhile has its own sign-in over the page.
  useEffect(() => {
    if (refused) finish(false);
  }, [refused, finish]);

  if (!ask) return null;
  return (
    <SignInDialog
      // A new one each time: the last one is still on its code step.
      key={ask.count}
      isOpen={ask.isOpen}
      onClose={() => finish(false)}
      onSignedIn={() => finish(true)}
      title="Confirm it is you"
      confirmingPhone={ask.phone}
      isRemembered={false}
    />
  );
}

/**
 * Puts the keyboard back where it was when the window closes. The browser does
 * this by itself, except for a button that is disabled while its request waits.
 */
function useFocusReturn(isOpen: boolean): void {
  const lastUsed = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const remember = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && !target.closest('dialog')) lastUsed.current = target;
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);

  useEffect(() => {
    const hasClosed = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    const target = lastUsed.current;
    if (!hasClosed || !target) return;

    const restore = () => {
      const now = document.activeElement;
      // Nowhere, or still on a field of the closed window.
      if (now === document.body || now?.closest('dialog:not([open])')) target.focus();
    };
    if (!target.matches(':disabled')) return restore();
    const enabled = new MutationObserver(() => {
      enabled.disconnect();
      restore();
    });
    enabled.observe(target, { attributeFilter: ['disabled'] });
    return () => enabled.disconnect();
  }, [isOpen]);
}

function readStamp(): number | null {
  try {
    return Number(localStorage.getItem(ADMIN_ACTIVITY_KEY)) || null;
  } catch {
    return null;
  }
}

function writeStamp(at: number | null): void {
  try {
    if (at === null) localStorage.removeItem(ADMIN_ACTIVITY_KEY);
    else localStorage.setItem(ADMIN_ACTIVITY_KEY, String(at));
  } catch {
    // Storage unavailable: there is no stored session to end either.
  }
}

/** Ends the session once no tab has seen any use of the admin area for 30 minutes. */
function useIdleSignOut(): void {
  useEffect(() => {
    let isEnding = false;

    const end = async () => {
      isEnding = true;
      await endIdleSession();
      writeStamp(null);
      isEnding = false;
    };

    const check = (isUse: boolean) => {
      if (isEnding) return;
      // Signed out: the next session starts its own 30 minutes.
      if (!getSession()) return writeStamp(null);
      const now = Date.now();
      const last = readStamp();
      // Asked before the use is written down: the first touch after a long sleep is too late.
      if (last !== null && now - last >= IDLE_LIMIT_MS) return void end();
      if (last === null || (isUse && now - last >= STAMP_EVERY_MS)) writeStamp(now);
    };

    const onUse = () => check(true);
    const onTick = () => check(false);

    // Opening the admin area is a use of it, unless the last one was too long ago.
    onUse();
    USE_EVENTS.forEach((name) =>
      window.addEventListener(name, onUse, { capture: true, passive: true }),
    );
    document.addEventListener('visibilitychange', onTick);
    const timer = window.setInterval(onTick, CHECK_EVERY_MS);

    return () => {
      USE_EVENTS.forEach((name) => window.removeEventListener(name, onUse, { capture: true }));
      document.removeEventListener('visibilitychange', onTick);
      window.clearInterval(timer);
    };
  }, []);
}
