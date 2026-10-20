import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useSession } from '@/lib/sessionContext';

/**
 * Where the buyer is, for deciding what is on sale.
 *
 * Sellers register the pincodes they deliver to, so this is what the catalogue
 * is filtered by. The account's own pincode — given during onboarding and
 * carried on the session, so it is the same on every device — is the answer
 * until the buyer says otherwise here: somebody ordering to a site rather than
 * to their home needs to be able to say so without editing their profile.
 *
 * Not persisted. A signed-in buyer gets their account's pincode back on every
 * launch, and a signed-out one is asked again. Worth storing when somebody
 * actually minds retyping it.
 */
interface LocationValue {
  pincode: string | null;
  /** True when it came from the account rather than from this screen. */
  isFromAccount: boolean;
  setPincode: (next: string | null) => void;
}

const LocationContext = createContext<LocationValue | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [chosen, setChosen] = useState<string | null>(null);

  const setPincode = useCallback(
    (next: string | null) => setChosen(next === '' ? null : next),
    [],
  );

  const value = useMemo(() => {
    const pincode = chosen ?? user?.pincode ?? null;

    return { pincode, isFromAccount: chosen === null && pincode !== null, setPincode };
  }, [chosen, user?.pincode, setPincode]);

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationValue {
  const value = useContext(LocationContext);

  if (!value) throw new Error('useLocation must be used inside a LocationProvider');
  return value;
}
