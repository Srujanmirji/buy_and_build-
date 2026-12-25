import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSession } from '@/lib/sessionContext';
import type { EnquireTarget, EnquiryForm } from './enquiry';
import { heldFormFor, takeEnquiry } from './enquiryHold';

/** Long enough for sign-in to finish leaving: iPhone cannot present a sheet over a modal still closing. */
const REOPEN_DELAY_MS = 600;

/**
 * A page's enquiry sheet: `enquire` opens it, and `sheet` goes to EnquireSheet.
 * Back from signing in, it opens again as the buyer left it. It does not send.
 *
 * `place` names this page: '/materials', '/material/mat-101', '/shop/<id>'.
 */
export function useEnquirySheet(place: string) {
  const { signOutCount } = useSession();
  const [open, setOpen] = useState<{ target: EnquireTarget; restored?: EnquiryForm } | null>(null);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        const held = takeEnquiry(place, signOutCount);
        if (held) setOpen({ target: held.target, restored: held });
      }, REOPEN_DELAY_MS);
      return () => clearTimeout(timer);
    }, [place, signOutCount]),
  );

  // A tap made before the timer fires takes over what was held, so the timer cannot replace the sheet it opened.
  const enquire = useCallback(
    (target: EnquireTarget) => {
      setOpen({ target, restored: heldFormFor(takeEnquiry(place, signOutCount), target) });
    },
    [place, signOutCount],
  );
  return {
    enquire,
    sheet: { place, target: open?.target ?? null, restored: open?.restored, onClose: () => setOpen(null) },
  };
}
