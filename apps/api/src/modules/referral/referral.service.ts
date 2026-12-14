import type { AuditRepository } from '../admin/audit.repository.js';
import type { IdentityService } from '../identity/identity.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type {
  AgentStanding,
  MyPayoutAccount,
  PayoutAccount,
  RevealedPayoutAccount,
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

import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../../platform/http/app-error.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { openAccountNumber, parsePayoutAccount, sealAccountNumber } from './payout-account.js';
import type { AgentBalance, AwardOutcome, ReferralRepository } from './referral.repository.js';

type Repository = Pick<
  ReferralRepository,
  | 'awardForApprovedListing'
  | 'createWithdrawal'
  | 'findAgentByCode'
  | 'findAgentByUserId'
  | 'findBalanceByUserId'
  | 'findPayoutAccount'
  | 'findPendingWithdrawal'
  | 'findWithdrawalPayout'
  | 'getFullSettings'
  | 'getSettings'
  | 'listAgents'
  | 'listLedger'
  | 'listPendingWithdrawals'
  | 'listWithdrawals'
  | 'setPayoutAccount'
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
  agent: Pick<AgentBalance, 'balancePoints' | 'hasPayoutAccount' | 'isRedemptionBlocked' | 'isRemoved'>,
  thresholdPoints: number,
  isPausedGlobally: boolean,
): BlockedReason | null {
  if (agent.isRemoved) return 'agent_removed';
  if (agent.isRedemptionBlocked) return 'redemption_blocked';
  if (isPausedGlobally) return 'redemption_paused';
  // Before the threshold, so an agent learns to add one while still earning.
  if (!agent.hasPayoutAccount) return 'no_payout_account';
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
    private readonly audit?: Pick<AuditRepository, 'record'> &
      Partial<Pick<AuditRepository, 'recordBefore'>>,
    private readonly payouts?: PayoutAccountDependencies,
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

    const request = await this.repository.createWithdrawal(agent.code, agent.balancePoints);
    // The account was removed between the check above and the request.
    if (!request) throw new ConflictError('WITHDRAWAL_NOT_ALLOWED', REASON_DETAIL.no_payout_account);

    return toWithdrawal(request);
  }

  // ---- payout account ------------------------------------------------------

  async getPayoutAccount(userId: string): Promise<MyPayoutAccount> {
    const agent = await this.repository.findPayoutAccount(userId);
    if (!agent) throw new NotFoundError('NOT_A_REFERRAL_AGENT', 'This account is not a referral agent');

    return { account: toPayoutAccount(agent) };
  }

  /**
   * Sets or changes where the agent is paid. Everything that can be refused
   * without the code is refused first, so a mistake does not cost a second OTP.
   * Then the code must prove this account's own number: a session alone is not
   * enough to send someone's money elsewhere.
   */
  async setPayoutAccount(
    user: { id: string; phone: string },
    body: Record<string, unknown>,
  ): Promise<PayoutAccount> {
    const account = parsePayoutAccount(body);

    const otp = {
      accessToken: typeof body.accessToken === 'string' ? body.accessToken : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      code: typeof body.code === 'string' ? body.code : undefined,
    };
    if (!otp.accessToken && !(otp.phone && otp.code)) {
      throw new BadRequestError('OTP_REQUIRED', 'Confirm with the code we texted to your number.');
    }

    const agent = await this.repository.findPayoutAccount(user.id);
    if (!agent) throw new NotFoundError('NOT_A_REFERRAL_AGENT', 'This account is not a referral agent');
    const key = this.requireKey();

    const verified = await this.requirePayouts().identity.verifyFreshOtp(otp);
    if (verified !== user.phone) {
      throw new ForbiddenError('OTP_WRONG_NUMBER', 'That code was for a different number from this account’s.');
    }

    const accountLast4 = account.accountNumber.slice(-4);
    const { lockActiveAccount, notifications } = this.requirePayouts();
    const updatedAt = await this.repository.setPayoutAccount(
      agent.code,
      {
        accountName: account.accountName,
        accountLast4,
        ifsc: account.ifsc,
        sealed: sealAccountNumber(key, agent.code, account.accountNumber),
      },
      // The account may have been deleted while the code was being checked.
      (tx) => lockActiveAccount(tx, user.id),
      // Told in the same transaction, so a change nobody hears about cannot stick.
      notifications &&
        (async (tx) => {
          await notifications.record(tx, {
            userId: user.id,
            kind: 'payout_account_changed',
            title: 'Your payout bank account was changed',
            body: `Referral payouts now go to the account ending ${accountLast4}. If you did not do this, contact support straight away.`,
            link: '/agent/earnings',
          });
        }),
    );
    if (!updatedAt) throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');

    await this.audit?.record({
      action: 'agent.payout_account.changed',
      actorUserId: user.id,
      detail: { accountLast4, ifsc: account.ifsc },
      subjectType: 'agent',
      subjectId: agent.code,
    });

    return { accountName: account.accountName, accountLast4, ifsc: account.ifsc, updatedAt: updatedAt.toISOString() };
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
        payee:
          row.payoutName && row.payoutLast4 && row.payoutIfsc
            ? { accountName: row.payoutName, accountLast4: row.payoutLast4, ifsc: row.payoutIfsc }
            : null,
      })),
    };
  }

  /**
   * The full account a pending withdrawal goes to, for the admin making the
   * transfer. Every reveal is audited: the privacy policy promises that each
   * access to a full number is recorded.
   */
  async revealWithdrawalPayoutAccount(
    withdrawalId: string,
    adminUserId: string,
  ): Promise<RevealedPayoutAccount> {
    const key = this.requireKey();
    const payout = await this.repository.findWithdrawalPayout(withdrawalId);

    if (!payout?.sealed || !payout.accountName || !payout.ifsc) {
      throw new NotFoundError(
        'WITHDRAWAL_PAYOUT_NOT_FOUND',
        'No pending withdrawal with an account to reveal — it may be settled, or from before accounts were kept.',
      );
    }

    // Recorded before the number is opened, and strictly: if the record cannot
    // be written, the number is not shown.
    const recordBefore = this.audit?.recordBefore?.bind(this.audit);
    if (!recordBefore) {
      throw new ServiceUnavailableError('AUDIT_UNAVAILABLE', 'This cannot be shown right now.');
    }
    try {
      await recordBefore({
        action: 'withdrawal.payout_account.viewed',
        actorUserId: adminUserId,
        detail: { agentCode: payout.agentCode },
        subjectType: 'withdrawal',
        subjectId: withdrawalId,
      });
    } catch {
      throw new ServiceUnavailableError('AUDIT_UNAVAILABLE', 'This cannot be shown right now. Try again.');
    }

    const accountNumber = openAccountNumber(key, payout.agentCode, payout.sealed);
    return { accountName: payout.accountName, accountNumber, ifsc: payout.ifsc };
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
    const transferReference = body.transferReference?.trim() || null;
    // Paid means money left: the bank's reference is the proof, as for sellers.
    // Checked after trimming, which is what is stored.
    if (
      body.status === 'paid' &&
      (!transferReference || transferReference.length < 4 || transferReference.length > 64)
    ) {
      throw new BadRequestError(
        'TRANSFER_REFERENCE_REQUIRED',
        'Enter the bank’s reference (UTR) for the transfer before marking it paid.',
      );
    }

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
      body.status === 'paid' ? transferReference : null,
    );

    await this.audit?.record({
      action: `withdrawal.${body.status}`,
      actorUserId: adminUserId,
      detail: { agentCode: pending.agentCode, points: pending.points, note: body.note, transferReference },
      subjectType: 'withdrawal',
      subjectId: withdrawalId,
    });

    if (!settled) {
      // Another admin settled it between the read above and this write.
      throw new ConflictError('WITHDRAWAL_ALREADY_SETTLED', 'That withdrawal was already settled');
    }

    return toWithdrawal(settled);
  }

  private requirePayouts(): PayoutAccountDependencies {
    if (!this.payouts) throw new Error('ReferralService was built without payout-account dependencies');
    return this.payouts;
  }

  /** Without the key nothing can be sealed or opened: say so, rather than store a number in the clear. */
  private requireKey(): Buffer {
    const key = this.payouts?.key;
    if (!key) {
      throw new ServiceUnavailableError(
        'PAYOUT_ACCOUNTS_UNAVAILABLE',
        'Bank accounts for payouts cannot be saved right now. Please try again later.',
      );
    }
    return key;
  }
}

export interface PayoutAccountDependencies {
  /** PAYOUT_ACCOUNT_KEY, or null when it is not configured. */
  key: Buffer | null;
  identity: Pick<IdentityService, 'verifyFreshOtp'>;
  /** identity's account lock (account-lock.ts), taken inside the save's transaction. */
  lockActiveAccount: (executor: Executor, userId: string) => Promise<boolean>;
  notifications?: Pick<NotificationsService, 'record'>;
}

function toPayoutAccount(row: {
  accountName: string | null;
  accountLast4: string | null;
  ifsc: string | null;
  updatedAt: Date | null;
}): PayoutAccount | null {
  if (!row.accountName || !row.accountLast4 || !row.ifsc || !row.updatedAt) return null;
  return {
    accountName: row.accountName,
    accountLast4: row.accountLast4,
    ifsc: row.ifsc,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const REASON_DETAIL: Record<BlockedReason, string> = {
  agent_removed:
    'Your agent account has been removed from the referral programme. Your balance is preserved — contact support to settle it.',
  redemption_blocked:
    'Withdrawals are paused on your account by Buy N Build. You are still earning points.',
  redemption_paused: 'Withdrawals are temporarily paused across the platform. Please try later.',
  no_payout_account: 'Add the bank account you want to be paid to before withdrawing.',
  below_threshold: 'Your balance is below the minimum withdrawal threshold.',
};

function toWithdrawal(row: {
  id: string;
  note: string | null;
  points: number;
  requestedAt: Date;
  settledAt: Date | null;
  status: 'requested' | 'paid' | 'rejected';
  transferReference?: string | null;
}): WithdrawalRequest {
  return {
    id: row.id,
    points: row.points,
    status: row.status,
    note: row.note,
    requestedAt: row.requestedAt.toISOString(),
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    transferReference: row.transferReference ?? null,
  };
}
