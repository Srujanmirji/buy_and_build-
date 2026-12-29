import { problemError } from './problem';
import {
  zAdminWithdrawalRequest,
  zMyPayoutAccount,
  zPayoutAccount,
  zReferralAdminAgent,
  zReferralAdminOverview,
  zReferralCodeCheck,
  zReferralSettings,
  zReferralSummary,
  zRevealedPayoutAccount,
  zWithdrawalRequest,
} from '@buybuild/contracts/schemas';
import type {
  AdminWithdrawalRequest,
  MyPayoutAccount,
  PayoutAccount,
  RevealedPayoutAccount,
  SetPayoutAccountRequest,
  ReferralAdminAgent,
  ReferralAdminOverview,
  ReferralCodeCheck,
  ReferralSettings,
  ReferralSummary,
  SettleWithdrawalRequest,
  UpdateReferralAgentRequest,
  UpdateReferralSettingsRequest,
  WithdrawalRequest,
} from '@buybuild/contracts/types';
import { apiFetch } from './api-origin';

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
  throw problemError(response, json, fallback);
}

export async function fetchReferralSummary(): Promise<ReferralSummary> {
  const response = await apiFetch('/v1/referral/me', { credentials: 'include' });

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
  const response = await apiFetch('/v1/referral/withdrawals', {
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

/**
 * Admin surface.
 *
 * The console read localStorage until now, which meant an admin raising the
 * withdrawal threshold raised it in their own browser, pausing redemptions
 * paused nothing, and the agents on screen were invented — while the ledger
 * these settings govern sat in Postgres. Every call below is admin-gated
 * server-side; hiding the controls only ever hid the buttons.
 */
async function adminRequest<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  if (!response.ok) await readProblem(response, fallback);

  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

export function fetchReferralAdminOverview(): Promise<ReferralAdminOverview> {
  return adminRequest(
    '/v1/referral/admin/overview',
    {},
    zReferralAdminOverview,
    'Could not load the referral programme.',
  );
}

export function updateReferralSettings(
  patch: UpdateReferralSettingsRequest,
): Promise<ReferralSettings> {
  return adminRequest(
    '/v1/referral/admin/settings',
    {
      body: JSON.stringify(patch),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zReferralSettings,
    'Could not save the programme settings.',
  );
}

export function updateReferralAgent(
  agentCode: string,
  patch: UpdateReferralAgentRequest,
): Promise<ReferralAdminAgent> {
  return adminRequest(
    `/v1/referral/admin/agents/${encodeURIComponent(agentCode)}`,
    {
      body: JSON.stringify(patch),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zReferralAdminAgent,
    'Could not update this agent.',
  );
}

/**
 * The full account a pending withdrawal goes to. The server logs every reveal,
 * so this is fetched only when the admin asks for it, never with the list.
 */
export function revealWithdrawalPayoutAccount(withdrawalId: string): Promise<RevealedPayoutAccount> {
  return adminRequest(
    `/v1/referral/admin/withdrawals/${encodeURIComponent(withdrawalId)}/payout-account`,
    {},
    zRevealedPayoutAccount,
    'Could not show this account.',
  );
}

/** Marking a payout paid is a money decision; the server records who made it. */
export function settleWithdrawal(
  withdrawalId: string,
  decision: SettleWithdrawalRequest,
): Promise<AdminWithdrawalRequest> {
  return adminRequest(
    `/v1/referral/admin/withdrawals/${encodeURIComponent(withdrawalId)}`,
    {
      body: JSON.stringify(decision),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zAdminWithdrawalRequest,
    'Could not settle this withdrawal.',
  );
}


/**
 * Whether a referral code can be used.
 *
 * The seller-facing input checked a localStorage list of agents, so a real
 * agent's code was rejected as invalid the moment a seller typed it — and the
 * server-side award logic never got the chance to run.
 */
export function checkReferralCode(agentCode: string): Promise<ReferralCodeCheck> {
  return adminRequest(
    `/v1/referral/codes/${encodeURIComponent(agentCode)}`,
    {},
    zReferralCodeCheck,
    'Could not check that referral code.',
  );
}

/** The bank account the signed-in agent is paid to, masked: never the full number. */
export async function fetchMyPayoutAccount(): Promise<MyPayoutAccount> {
  const response = await apiFetch('/v1/referral/me/payout-account', { credentials: 'include' });
  if (!response.ok) await readProblem(response, 'Could not load your payout account.');

  const parsed = zMyPayoutAccount.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * Sets or changes the payout account. `phone` and `code` are a fresh OTP for the
 * account's own number: the server refuses the change without one.
 */
export async function setMyPayoutAccount(
  details: SetPayoutAccountRequest & Required<Pick<SetPayoutAccountRequest, 'phone' | 'code'>>,
): Promise<PayoutAccount> {
  const response = await apiFetch('/v1/referral/me/payout-account', {
    body: JSON.stringify(details),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT',
  });
  if (!response.ok) await readProblem(response, 'Could not save your payout account.');

  const parsed = zPayoutAccount.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
