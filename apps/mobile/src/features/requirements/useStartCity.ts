import { useEffect, useState } from 'react';
import { useProfile } from '@/features/account/useProfile';
import { useCity } from '@/features/home/useCity';

/** A slow account must not hold the form back. */
const PROFILE_WAIT_MS = 3000;

/**
 * The city a new requirement starts with: the one chosen in the app, else the
 * account's, else none. Never the busiest city Home falls back to: that would
 * post for somewhere the buyer did not pick. Undefined while still finding out.
 */
export function useStartCity(userId: string | null): string | undefined {
  const { chosen, isChosenRead } = useCity();
  const profile = useProfile(userId);
  const [isWaitOver, setWaitOver] = useState(false);
  useEffect(() => {
    const wait = setTimeout(() => setWaitOver(true), PROFILE_WAIT_MS);
    return () => clearTimeout(wait);
  }, []);
  if (!isChosenRead) return undefined;
  const city = chosen?.name ?? profile.data?.city;
  if (city) return city;
  // `isFetching`, not `isPending`: offline, the latter never ends.
  return !isWaitOver && profile.data === undefined && profile.isFetching ? undefined : '';
}
