import type { AgentApplicationStatus } from '@buybuild/contracts/types';

/**
 * Whether to show "Become an agent or builder": only once the account is known
 * to have no application (`null`), and is not an agent already.
 */
export function offersApplication(
  accountRole: string | undefined,
  application: AgentApplicationStatus | null | undefined,
): boolean {
  return application === null && accountRole !== 'agent';
}
