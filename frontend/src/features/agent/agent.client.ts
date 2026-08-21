import { zAgentStanding, zProblem } from '@buybuild/contracts/schemas';
import type { AgentStanding } from '@buybuild/contracts/types';

/**
 * Whether this account may use the agent workspace.
 *
 * The guard used to read localStorage, so setting one key in DevTools opened
 * the workspace. The pages behind it call real APIs that only ever return the
 * caller's own data, so what a stranger got was an empty workspace rather than
 * someone else's — but it was still the one role in the app with no
 * authentication at all.
 */
export async function fetchAgentStanding(): Promise<AgentStanding> {
  const response = await fetch('/v1/referral/agents/me', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not check your access.',
    );
  }

  const parsed = zAgentStanding.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
