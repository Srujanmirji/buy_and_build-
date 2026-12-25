import { useSession } from '@/lib/sessionContext';
import { accountBlock } from './accountBlock';
import { useProfile } from './useProfile';

/** The profile is asked again as screens open, so it knows of a block or its lifting before the session does. */
export function useAccountBlock() {
  const { user } = useSession();
  const profile = useProfile(user?.id ?? null);
  return accountBlock(user && (profile.data ?? user));
}
