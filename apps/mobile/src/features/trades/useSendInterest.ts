import { useCallback, useState } from 'react';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { useLocation } from '@/features/location/locationStore';
import { useSession } from '@/lib/sessionContext';
import { interestService } from './providerDisplay';
import { signInReturn } from './providerSearch';
import { useShowInterest } from './useInterests';
import { useSearchArea } from './useProviders';

/** The API's limit on the area named in an interest. */
const AREA_MAX = 80;

export interface SentInterest {
  provider: PublicProvider;
  /** The district that was sent, or null when none was. */
  area: string | null;
}

/**
 * "I'm interested", from a business's page or from its card. Only a tap sends
 * it. Signed out, this is the moment people sign in; they come back here and
 * nothing is sent until they tap again.
 */
export function useSendInterest() {
  const { user } = useSession();
  const path = usePathname();
  const params = useLocalSearchParams();
  const { pincode } = useLocation();
  const { district } = useSearchArea(pincode, false);
  const interest = useShowInterest();
  const [sent, setSent] = useState<SentInterest | null>(null);
  const close = useCallback(() => setSent(null), []);

  const send = (provider: PublicProvider) => {
    if (user === null) {
      return router.push(`/auth?next=${encodeURIComponent(signInReturn(path, params))}`);
    }
    // One at a time: a second send would drop the first one's "Interest sent".
    if (interest.isPending) return;
    // The trade, in the website's words, so the owner's counts add up. The area is the buyer's own district, if they gave one.
    const area = district?.slice(0, AREA_MAX) ?? null;
    const body = { service: interestService(provider.category), ...(area ? { area } : {}) };
    interest.mutate(
      { listingCode: provider.listingCode, ...body },
      { onSuccess: () => setSent({ provider, area }) },
    );
  };

  const tried = interest.variables?.listingCode ?? null;
  return {
    send,
    sent,
    close,
    /** What one business's button and error line need. */
    of: (listingCode: string) => ({
      isSending: interest.isPending && tried === listingCode,
      error: interest.error && tried === listingCode ? interest.error.message : null,
    }),
  };
}

export type SendInterest = ReturnType<typeof useSendInterest>;
