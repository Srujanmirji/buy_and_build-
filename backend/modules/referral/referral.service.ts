import type { ReferralSummary, WithdrawalRequest } from '@buybuild/contracts/types';

import { ConflictError, NotFoundError } from '../../src/http/app-error.js';
import type { AgentBalance, ReferralRepository } from './referral.repository.js';

type Repository = Pick<
  ReferralRepository,
  'createWithdrawal' | 'findBalanceByUserId' | 'getSettings' | 'listLedger' | 'listWithdrawals'
>;

type BlockedReason = NonNullable<ReferralSummary['withdrawalBlockedReason']>;

/**
 * Why this agent cannot withdraw right now, or null if they can.
 *
 * Order matters: a removed agent is told they are removed rather than that they
 * are short of the threshold, because the threshold is not their problem.
 */
export function withdrawalBlockedReason(
  agent: Pick<AgentBalance, 'balancePoints' | 'isRedemptionBlocked' | 'isRemoved'>,
  thresholdPoints: number,
  isPausedGlobally: boolean,
): BlockedReason | null {
  if (agent.isRemoved) return 'agent_removed';
  if (agent.isRedemptionBlocked) return 'redemption_blocked';
  if (isPausedGlobally) return 'redemption_paused';
  if (agent.balancePoints < thresholdPoints) return 'below_threshold';
  return null;
}

export class ReferralService {
  constructor(private readonly repository: Repository) {}

  async getSummaryForUser(userId: string): Promise<ReferralSummary> {
    const agent = await this.repository.findBalanceByUserId(userId);

    if (!agent) {
      throw new NotFoundError('This account is not a referral agent', 'NOT_A_REFERRAL_AGENT');
    }

    const config = await this.repository.getSettings();
    const [ledger, withdrawals] = await Promise.all([
      this.repository.listLedger(agent.code),
      this.repository.listWithdrawals(agent.code),
    ]);

    const blockedReason = withdrawalBlockedReason(
      agent,
      config.withdrawalThresholdPoints,
      config.isRedemptionPausedGlobally,
    );

    return {
      agentCode: agent.code,
      agentName: agent.agentName,
      balancePoints: agent.balancePoints,
      lifetimeEarnedPoints: agent.lifetimeEarnedPoints,
      approvedListings: agent.approvedListings,
      withdrawalThresholdPoints: config.withdrawalThresholdPoints,
      canWithdraw: blockedReason === null,
      ...(blockedReason ? { withdrawalBlockedReason: blockedReason } : {}),
      ledger: ledger.map((entry) => ({
        id: entry.id,
        entryType: entry.entryType,
        points: entry.points,
        note: entry.note,
        createdAt: entry.createdAt.toISOString(),
      })),
      withdrawals: withdrawals.map(toWithdrawal),
    };
  }

  /**
   * Withdraws the whole available balance.
   *
   * The amount is read from the ledger here rather than accepted from the
   * client — a client-supplied amount is a request to be paid whatever it asks
   * for, and no amount of validation makes that safe.
   */
  async requestWithdrawal(userId: string): Promise<WithdrawalRequest> {
    const agent = await this.repository.findBalanceByUserId(userId);

    if (!agent) {
      throw new NotFoundError('This account is not a referral agent', 'NOT_A_REFERRAL_AGENT');
    }

    const config = await this.repository.getSettings();
    const blockedReason = withdrawalBlockedReason(
      agent,
      config.withdrawalThresholdPoints,
      config.isRedemptionPausedGlobally,
    );

    if (blockedReason) {
      throw new ConflictError('WITHDRAWAL_NOT_ALLOWED', REASON_DETAIL[blockedReason]);
    }

    return toWithdrawal(await this.repository.createWithdrawal(agent.code, agent.balancePoints));
  }
}

const REASON_DETAIL: Record<BlockedReason, string> = {
  agent_removed:
    'Your agent account has been removed from the referral programme. Your balance is preserved — contact support to settle it.',
  redemption_blocked:
    'Withdrawals are paused on your account by Buy N Build. You are still earning points.',
  redemption_paused: 'Withdrawals are temporarily paused across the platform. Please try later.',
  below_threshold: 'Your balance is below the minimum withdrawal threshold.',
};

function toWithdrawal(row: {
  id: string;
  note: string | null;
  points: number;
  requestedAt: Date;
  settledAt: Date | null;
  status: 'requested' | 'paid' | 'rejected';
}): WithdrawalRequest {
  return {
    id: row.id,
    points: row.points,
    status: row.status,
    note: row.note,
    requestedAt: row.requestedAt.toISOString(),
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
  };
}
