import { useEffect } from 'react';
import { endIdleSession, getSession } from '../../shared/stores/session.store';

/** When the admin area was last used, in any tab of this browser. */
export const ADMIN_ACTIVITY_KEY = 'buybuild_admin_active_at_v1';
const IDLE_LIMIT_MS = 30 * 60_000;
const CHECK_EVERY_MS = 30_000;
/** How often use is written down, so that a moving pointer is not a stream of writes. */
const STAMP_EVERY_MS = 5_000;
const USE_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/** Looks after the staff session while the admin area is open. */
export function StaffSessionWatch() {
  useIdleSignOut();
  return null;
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

    // Opening the admin area is a use of it.
    if (getSession()) writeStamp(Date.now());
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
