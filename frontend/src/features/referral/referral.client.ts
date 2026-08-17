import { zProblem, zReferralSummary, zWithdrawalRequest } from '@buybuild/contracts/schemas';
import type { ReferralSummary, WithdrawalRequest } from '@buybuild/contracts/types';

/**
 * Referral money, read from the server.
 *
 * This replaces the localStorage ledger for the agent-facing surface. The old
 * one computed the balance in the browser, which meant anyone could open
 * DevTools, set their own balance, and request a payout for it. Balance and
 * eligibility are now decided by the database and simply reported here.
 */
async function readProblem(response: Response, fallback: string): Promise<never> {
  const json: unknown = await response.json().catch(() => null);
  const problem = zProblem.safeParse(json);

  throw new Error(problem.success ? (problem.data.detail ?? problem.data.title) : fallback);
}

export async function fetchReferralSummary(): Promise<ReferralSummary> {
  const response = await fetch('/v1/referral/me', { credentials: 'include' });

  if (!response.ok) {
    await readProblem(response, 'Could not load your referral earnings.');
  }

  const parsed = zReferralSummary.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('The server returned an unexpected response.');
  }

  return parsed.data;
}

/**
 * Requests a payout of the whole available balance.
 *
 * Deliberately takes no amount: the server reads it from the ledger. A client
 * that could name its own figure is a client asking to be paid anything.
 */
export async function requestWithdrawal(): Promise<WithdrawalRequest> {
  const response = await fetch('/v1/referral/withdrawals', {
    credentials: 'include',
    method: 'POST',
  });

  if (!response.ok) {
    await readProblem(response, 'Could not request your withdrawal.');
  }

  const parsed = zWithdrawalRequest.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('The server returned an unexpected response.');
  }

  return parsed.data;
}
