import { useCallback, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { useLocation } from '@/features/location/locationStore';
import { useSession } from '@/lib/sessionContext';
import { businessViewer } from './myBusinesses';
import { signInReturn } from './providerSearch';
import { useShowInterest } from './useInterests';
import { useMyProviders, useSearchArea } from './useProviders';
import { workChoices, type WorkChoice } from './workNeeded';

/** The API's limit on the area named in an interest. */
const AREA_MAX = 80;

export interface SentInterest {
  provider: PublicProvider;
  /** The district that was sent, or null when none was. */
  area: string | null;
  /** The work that was asked for, in the words the person chose it by. */
  work: string;
}

/**
 * "I'm interested", from a business's page or from its card. Only a tap sends
 * it; a business that does more than one kind of work is asked about first
 * (`WorkNeededSheet`). Signed out, this is the moment people sign in; they come back here and
 * nothing is sent until they tap again.
 */
export function useSendInterest() {
  const { user } = useSession();
  const path = usePathname();
  const params = useLocalSearchParams();
  const { pincode } = useLocation();
  const { district } = useSearchArea(pincode, false);
  const interest = useShowInterest();
  const gate = useBlockedGate();
  // One cached request for the screen: no card asks for itself.
  const mine = useMyProviders(user?.id ?? null);
  const isOwn = (listingCode: string) =>
    businessViewer({
      isSignedIn: user !== null,
      mine: mine.data,
      isStuck: mine.isError || mine.fetchStatus === 'paused',
      listingCode,
    }) === 'owner';
  const [sent, setSent] = useState<SentInterest | null>(null);
  const close = useCallback(() => setSent(null), []);
  // The business being asked about is kept after closing, so the sheet can slide away.
  const [asking, setAsking] = useState<PublicProvider | null>(null);
  const [isAsking, setOpen] = useState(false);
  // The district is the buyer's own, if they gave one.
  const area = district?.slice(0, AREA_MAX) ?? null;

  const post = (provider: PublicProvider, work: WorkChoice) => {
    // One at a time: a second send would drop the first one's "Interest sent".
    if (interest.isPending) return;
    const body = { service: work.sent, ...(area ? { area } : {}) };
    interest.mutate(
      { listingCode: provider.listingCode, ...body },
      {
        onSuccess: () => {
          setOpen(false);
          setSent({ provider, area, work: work.label });
        },
        // The error line has no live region: without this a screen reader hears nothing.
        onError: (cause) => AccessibilityInfo.announceForAccessibility(cause.message),
      },
    );
  };

  const send = (provider: PublicProvider) => {
    if (user === null) {
      return router.push(`/auth?next=${encodeURIComponent(signInReturn(path, params))}`);
    }
    if (gate.stop()) return;
    // The server refuses an owner's interest.
    if (interest.isPending || isOwn(provider.listingCode)) return;
    const [first, ...others] = workChoices(provider);
    if (others.length === 0) return post(provider, first);
    interest.reset();
    setAsking(provider);
    setOpen(true);
  };

  const tried = interest.variables?.listingCode ?? null;
  return {
    send,
    sent,
    /** Drawn by `WorkNeededSheet`, which every screen that can send has. */
    blockedSheet: gate.sheet,
    close,
    area,
    /** The "What do you need?" sheet. */
    asking,
    isAsking,
    cancel: () => setOpen(false),
    choose: (work: WorkChoice) => {
      if (asking) post(asking, work);
    },
    /** What one business's button and error line need. */
    of: (listingCode: string) => ({
      isOwn: isOwn(listingCode),
      isSending: interest.isPending && tried === listingCode,
      error: interest.error && tried === listingCode ? interest.error.message : null,
    }),
  };
}

export type SendInterest = ReturnType<typeof useSendInterest>;
