import { useSession } from '@/lib/sessionContext';
import { offersApplication } from './becomePro';
import { useMyAgentApplication } from './useMyAgentApplication';

/** For the rows and buttons that lead to the page: true only for a signed-in account that never applied. */
export function useCanApply(): boolean {
  const { user } = useSession();
  const application = useMyAgentApplication(user?.id ?? null);
  return Boolean(user) && offersApplication(user?.role, application.data);
}
