import type { AuditRepository } from '../admin/audit.repository.js';
import type {
  AgentStanding,
  ReferralAdminAgent,
  ReferralAdminOverview,
  ReferralSettings,
  ReferralSummary,
  SettleWithdrawalRequest,
  UpdateReferralAgentRequest,
  UpdateReferralSettingsRequest,
  WithdrawalRequest,
  ReferralCodeCheck,
} from '@buybuild/contracts/types';

import { ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { AgentBalance, AwardOutcome, ReferralRepository } from './referral.repository.js';

type Repository = Pick<
  ReferralRepository,
  | 'awardForApprovedListing'
  | 'createWithdrawal'
  | 'findAgentByCode'
  | 'findAgentByUserId'
  | 'findBalanceByUserId'
  | 'findPendingWithdrawal'
  | 'getFullSettings'
  | 'getSettings'
  | 'listAgents'
  | 'listLedger'
  | 'listPendingWithdrawals'
  | 'listWithdrawals'
  | 'settleWithdrawal'
  | 'updateAgent'
  | 'updateSettings'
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
  /**
   * The audit recorder is optional so every existing test that builds this
   * service with a bare repository keeps working — and so a missing recorder
   * can never stop a payout being settled.
   */
  constructor(
    private readonly repository: Repository,
    private readonly audit?: Pick<AuditRepository, 'record'>,
  ) {}

  /** Pays the referring agent for a listing an admin kept. Called by estate on approval. */
  async awardForApprovedListing(
    listingId: string,
    referralCode: string | null,
    postedByUserId: string,
  ): Promise<AwardOutcome> {
    return this.repository.awardForApprovedListing(listingId, referralCode, postedByUserId);
  }

  /**
   * Whether a referral code can be used, for the input a seller types into.
   *
   * An unusable code is a 200 with `isUsable: false`, not an error — the caller
   * is asking a question, not failing. The agent's name comes back only when
   * the code is usable, so guessing at codes reveals nothing about the ones
   * that miss.
   *
   * An agent's own code is refused here, by who is asking, so no form has to
   * know the agent's code to warn them. The database refuses the award again.
   */
  async checkCode(agentCode: string, askingUserId: string): Promise<ReferralCodeCheck> {
    const agent = await this.repository.findAgentByCode(agentCode.trim().toUpperCase());

    if (!agent) return { isUsable: false, agentName: null, reason: 'unknown_code' };
    if (agent.userId === askingUserId) return { isUsable: false, agentName: null, reason: 'own_code' };
    if (agent.isRemoved) return { isUsable: false, agentName: null, reason: 'removed' };
    if (!agent.isApproved) return { isUsable: false, agentName: null, reason: 'not_approved' };

    return { isUsable: true, agentName: agent.agentName, reason: null };
  }

  /**
   * Whether this account may use the agent workspace.
   *
   * Deliberately a 200 with isAgent:false rather than a 404. The caller is
   * asking a question about itself, and "no" is an answer — the guard needs to
   * tell "not an agent" apart from "the request failed", because those lead
   * somewhere different for the person waiting.
   */
  async getAgentStanding(userId: string): Promise<AgentStanding> {
    const agent = await this.repository.findAgentByUserId(userId);

    if (!agent) {
      return { isAgent: false, isApproved: false, isRemoved: false, agentCode: null, agentName: null };
    }

    return {
      isAgent: true,
      isApproved: agent.isApproved,
      isRemoved: agent.isRemoved,
      agentCode: agent.code,
      agentName: agent.agentName,
    };
  }

  async getSummaryForUser(userId: string): Promise<ReferralSummary> {
    const agent = await this.repository.findBalanceByUserId(userId);

    if (!agent) {
      throw new NotFoundError('NOT_A_REFERRAL_AGENT', 'This account is not a referral agent');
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
      throw new NotFoundError('NOT_A_REFERRAL_AGENT', 'This account is not a referral agent');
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

  // ---- admin ---------------------------------------------------------------

  async getAdminOverview(): Promise<ReferralAdminOverview> {
    const [settings, agents, pending] = await Promise.all([
      this.repository.getFullSettings(),
      this.repository.listAgents(),
      this.repository.listPendingWithdrawals(),
    ]);

    return {
      settings,
      agents,
      pendingWithdrawals: pending.map((row) => ({
        ...toWithdrawal(row),
        agentCode: row.agentCode,
      })),
    };
  }

  async updateSettings(
    patch: UpdateReferralSettingsRequest,
    adminUserId: string,
  ): Promise<ReferralSettings> {
    const before = await this.repository.getSettings();
    const settings = await this.repository.updateSettings(patch, adminUserId);

    // Recorded with what it was as well as what it became: "threshold changed"
    // answers nothing six weeks later when an agent asks why they could not
    // withdraw on a particular day.
    await this.audit?.record({
      action: 'referral.settings.changed',
      actorUserId: adminUserId,
      detail: { before, after: settings },
      subjectType: 'referral_settings',
      subjectId: 'global',
    });

    return settings;
  }

  async updateAgent(
    agentCode: string,
    patch: UpdateReferralAgentRequest,
    adminUserId: string,
  ): Promise<ReferralAdminAgent> {
    const agent = await this.repository.updateAgent(agentCode, patch);

    if (!agent) {
      throw new NotFoundError('AGENT_NOT_FOUND', `No referral agent with code ${agentCode}`);
    }

    await this.audit?.record({
      action: 'referral.agent.changed',
      actorUserId: adminUserId,
      detail: { ...patch },
      subjectType: 'agent',
      subjectId: agentCode,
    });

    return agent;
  }

  /**
   * Settles a pending request.
   *
   * Rejecting returns the points as a fresh positive entry rather than removing
   * the debit — an agent whose payout is refused must get their balance back,
   * and the ledger must still show that it was asked for and refused.
   */
  async settleWithdrawal(
    withdrawalId: string,
    body: SettleWithdrawalRequest,
    adminUserId: string,
  ): Promise<WithdrawalRequest> {
    const pending = await this.repository.findPendingWithdrawal(withdrawalId);

    if (!pending) {
      throw new NotFoundError(
        'WITHDRAWAL_NOT_PENDING',
        'No pending withdrawal with that id — it may already be settled',
      );
    }

    const settled = await this.repository.settleWithdrawal(
      withdrawalId,
      body.status,
      adminUserId,
      body.note,
      body.status === 'rejected' ? { agentCode: pending.agentCode, points: pending.points } : null,
    );

    await this.audit?.record({
      action: `withdrawal.${body.status}`,
      actorUserId: adminUserId,
      detail: { agentCode: pending.agentCode, points: pending.points, note: body.note },
      subjectType: 'withdrawal',
      subjectId: withdrawalId,
    });

    if (!settled) {
      // Another admin settled it between the read above and this write.
      throw new ConflictError('WITHDRAWAL_ALREADY_SETTLED', 'That withdrawal was already settled');
    }

    return toWithdrawal(settled);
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
