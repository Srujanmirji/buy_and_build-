import { useQuery } from '@tanstack/react-query';
import { getMyAgentApplication } from './agentApplication.client';

/** Only asked for when somebody is signed in. */
export function useMyAgentApplication(userId: string | null) {
  return useQuery({
    queryKey: ['agent-application', userId],
    queryFn: getMyAgentApplication,
    enabled: userId !== null,
  });
}
