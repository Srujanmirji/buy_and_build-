import { zAgentApplicationStatus } from '@buybuild/contracts/schemas';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

const parseStatus = parsedWith<AgentApplicationStatus>(zAgentApplicationStatus);

/** The signed-in account's agent or builder application, or null when it never applied. */
export function getMyAgentApplication(): Promise<AgentApplicationStatus | null> {
  return apiRequest('/v1/agent-applications/mine', (json) => (json === null ? null : parseStatus(json)), {
    fallbackError: 'Could not load your application.',
  });
}
