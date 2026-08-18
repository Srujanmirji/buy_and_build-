import {
  zReferralAdminAgent,
  zReferralAdminOverview,
  zReferralSettings,
  zWithdrawalRequest,
} from '@buybuild/contracts/schemas';
import type {
  ReferralAdminAgent,
  ReferralAdminOverview,
  ReferralSettings,
  SettleWithdrawalRequest,
  UpdateReferralAgentRequest,
  UpdateReferralSettingsRequest,
  WithdrawalRequest,
} from '@buybuild/contracts/types';
import { zProblem } from '@buybuild/contracts/schemas';

/**
 * Admin referral controls.
 *
 * The API requires the admin role on every one of these. Hiding the buttons in
 * the client is presentation; the gate is server-side.
 */
async function send<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : fallback,
    );
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

const asJson = (body: unknown): RequestInit => ({
  body: JSON.stringify(body),
  headers: { 'Content-Type': 'application/json' },
  method: 'PATCH',
});

export function fetchReferralAdminOverview(): Promise<ReferralAdminOverview> {
  return send(
    '/v1/referral/admin/overview',
    {},
    zReferralAdminOverview,
    'Could not load the referral programme.',
  );
}

export function updateReferralSettings(
  patch: UpdateReferralSettingsRequest,
): Promise<ReferralSettings> {
  return send(
    '/v1/referral/admin/settings',
    asJson(patch),
    zReferralSettings,
    'Could not update the settings.',
  );
}

export function updateReferralAgent(
  agentCode: string,
  patch: UpdateReferralAgentRequest,
): Promise<ReferralAdminAgent> {
  return send(
    `/v1/referral/admin/agents/${encodeURIComponent(agentCode)}`,
    asJson(patch),
    zReferralAdminAgent,
    'Could not update the agent.',
  );
}

export function settleWithdrawal(
  withdrawalId: string,
  body: SettleWithdrawalRequest,
): Promise<WithdrawalRequest> {
  return send(
    `/v1/referral/admin/withdrawals/${encodeURIComponent(withdrawalId)}`,
    asJson(body),
    zWithdrawalRequest,
    'Could not settle the withdrawal.',
  );
}
