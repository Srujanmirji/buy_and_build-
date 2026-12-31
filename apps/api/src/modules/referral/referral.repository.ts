import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { erasedPhone } from '../identity/erased-phone.js';
import { users } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { agentBalances, agents, ledgerEntries, settings, withdrawals } from './referral.schema.js';

export interface AgentBalance {
  agentName: string;
  /** Whether a payout bank account is on file. Withdrawals need one. */
  hasPayoutAccount: boolean;
  approvedListings: number;
  balancePoints: number;
  code: string;
  isApproved: boolean;
  isRedemptionBlocked: boolean;
  isRemoved: boolean;
  lifetimeEarnedPoints: number;
}

export interface ReferralSettingsRow {
  isRedemptionPausedGlobally: boolean;
  withdrawalThresholdPoints: number;
}

/** Why an award was not paid. Mirrors the reasons the database enforces. */
export type AwardRejection =
  | 'no_referral_code'
  | 'unknown_code'
  | 'agent_not_approved'
  | 'agent_removed'
  | 'self_referral'
  | 'already_awarded';

export type AwardOutcome =
  | { agentCode: string; paid: true; points: number }
  | { paid: false; reason: AwardRejection };

export class ReferralRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Credits the referring agent for an approved listing.
   *
   * Almost every rule here is enforced by the database, not by this method: a
   * unique index allows one award per listing, a trigger rejects self-referral
   * and an unapproved or removed agent, and another pins the amount to the
   * configured rate. So the safe implementation is to attempt the insert and
   * translate whatever the database says — checking first and inserting after
   * would leave a race between the two.
   */
  async awardForApprovedListing(
    listingId: string,
    referralCode: string | null,
    postedByUserId: string,
  ): Promise<AwardOutcome> {
    if (!referralCode) return { paid: false, reason: 'no_referral_code' };

    const agent = await this.findAgentByCode(referralCode);
    if (!agent) return { paid: false, reason: 'unknown_code' };

    const [config] = await this.database
      .select({ points: settings.pointsPerApprovedListing })
      .from(settings)
      .limit(1);

    const points = config?.points ?? 400;

    try {
      await this.database.insert(ledgerEntries).values({
        agentCode: referralCode,
        entryType: 'earn',
        points,
        listingId,
        listingKind: 'property',
        referredUserId: postedByUserId,
        note: 'Approved listing',
      });

      return { agentCode: referralCode, paid: true, points };
    } catch (error) {
      return { paid: false, reason: classifyAwardFailure(error) };
    }
  }

  /**
   * The balance comes from the agent_balances view, which is `sum(points)` over
   * the append-only ledger. There is deliberately no stored balance column to
   * read instead — a number that can drift from its own history is the classic
   * way ledgers start lying.
   */
  /**
   * This user's standing as an agent, if they have one.
   *
   * Separate from findBalanceByUserId because the workspace guard asks a
   * different question — may this account be here — and does not need a ledger
   * read to answer it.
   */
  async findAgentByUserId(userId: string) {
    const [row] = await this.database
      .select({
        code: agents.code,
        agentName: agents.agentName,
        isApproved: agents.isApproved,
        isRemoved: agents.isRemoved,
      })
      .from(agents)
      .where(eq(agents.userId, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * One agent, by code, for checking whether a referral code can be used. The
   * code of a deleted account is nobody's: null, as if it had never existed.
   */
  async findAgentByCode(agentCode: string) {
    const [row] = await this.database
      .select({
        code: agents.code,
        userId: agents.userId,
        agentName: agents.agentName,
        isApproved: agents.isApproved,
        isRemoved: agents.isRemoved,
        phone: users.phone,
      })
      .from(agents)
      .innerJoin(users, eq(users.id, agents.userId))
      .where(eq(agents.code, agentCode))
      .limit(1);

    if (!row) return null;
    const { phone, ...agent } = row;
    return phone === erasedPhone(agent.userId) ? null : agent;
  }

  async findBalanceByUserId(userId: string): Promise<AgentBalance | null> {
    const [agent] = await this.database
      .select({ code: agents.code, hasPayoutAccount: sql<boolean>`${agents.payoutAccountEnc} is not null` })
      .from(agents)
      .where(eq(agents.userId, userId))
      .limit(1);

    if (!agent) return null;

    const [row] = await this.database
      .select()
      .from(agentBalances)
      .where(eq(agentBalances.code, agent.code))
      .limit(1);

    if (!row) return null;

    return {
      agentName: row.agentName,
      hasPayoutAccount: agent.hasPayoutAccount,
      // The view returns bigint for the sums; these are rupee counts, nowhere
      // near a range where Number loses precision.
      approvedListings: Number(row.approvedListings),
      balancePoints: Number(row.balancePoints),
      code: row.code,
      isApproved: row.isApproved,
      isRedemptionBlocked: row.isRedemptionBlocked,
      isRemoved: row.isRemoved,
      lifetimeEarnedPoints: Number(row.lifetimeEarnedPoints),
    };
  }

  async getSettings(): Promise<ReferralSettingsRow> {
    const [row] = await this.database
      .select({
        isRedemptionPausedGlobally: settings.isRedemptionPausedGlobally,
        withdrawalThresholdPoints: settings.withdrawalThresholdPoints,
      })
      .from(settings)
      .limit(1);

    if (!row) throw new Error('referral.settings has no row');

    return row;
  }

  async listLedger(agentCode: string, limit = 50) {
    return this.database
      .select({
        id: ledgerEntries.id,
        entryType: ledgerEntries.entryType,
        points: ledgerEntries.points,
        note: ledgerEntries.note,
        createdAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.agentCode, agentCode))
      .orderBy(desc(ledgerEntries.createdAt))
      .limit(limit);
  }

  async listWithdrawals(agentCode: string, limit = 50) {
    return this.database
      .select({
        id: withdrawals.id,
        points: withdrawals.points,
        status: withdrawals.status,
        note: withdrawals.note,
        requestedAt: withdrawals.requestedAt,
        settledAt: withdrawals.settledAt,
        transferReference: withdrawals.transferReference,
      })
      .from(withdrawals)
      .where(eq(withdrawals.agentCode, agentCode))
      .orderBy(desc(withdrawals.requestedAt))
      .limit(limit);
  }

  /**
   * Records the request and its matching negative ledger entry in one
   * transaction.
   *
   * Both or neither: a request without its debit would let the same balance be
   * withdrawn twice, and a debit without its request would take points the
   * agent could never be paid for. The database also re-checks eligibility and
   * the balance floor inside the ledger trigger, so a race that slipped past
   * the read below still cannot overdraw.
   */
  async createWithdrawal(agentCode: string, points: number) {
    return this.database.transaction(async (tx) => {
      // The account is copied onto the request in the same transaction, so a
      // change made afterwards cannot redirect this payout. No account, no
      // request: null, and nothing is debited.
      const [payee] = await tx
        .select({
          name: agents.payoutAccountName,
          last4: agents.payoutAccountLast4,
          ifsc: agents.payoutIfsc,
          sealed: agents.payoutAccountEnc,
        })
        .from(agents)
        .where(and(eq(agents.code, agentCode), isNotNull(agents.payoutAccountEnc)))
        .limit(1);

      if (!payee) return null;

      const [request] = await tx
        .insert(withdrawals)
        .values({
          agentCode,
          points,
          payoutName: payee.name,
          payoutLast4: payee.last4,
          payoutIfsc: payee.ifsc,
          payoutAccountEnc: payee.sealed,
        })
        .returning({
          id: withdrawals.id,
          points: withdrawals.points,
          status: withdrawals.status,
          note: withdrawals.note,
          requestedAt: withdrawals.requestedAt,
          settledAt: withdrawals.settledAt,
          transferReference: withdrawals.transferReference,
        });

      if (!request) throw new Error('Withdrawal insert returned no row');

      await tx.insert(ledgerEntries).values({
        agentCode,
        entryType: 'withdrawal',
        points: -points,
        withdrawalId: request.id,
        note: `Withdrawal requested (${points} points)`,
      });

      return request;
    });
  }

  // ---- admin ---------------------------------------------------------------

  async listAgents() {
    const rows = await this.database.select().from(agentBalances).orderBy(agentBalances.code);

    return rows.map((row) => ({
      agentName: row.agentName,
      approvedListings: Number(row.approvedListings),
      balancePoints: Number(row.balancePoints),
      code: row.code,
      isApproved: row.isApproved,
      isRedemptionBlocked: row.isRedemptionBlocked,
      isRemoved: row.isRemoved,
      lifetimeEarnedPoints: Number(row.lifetimeEarnedPoints),
    }));
  }

  async listPendingWithdrawals(limit = 100) {
    return this.database
      .select({
        id: withdrawals.id,
        agentCode: withdrawals.agentCode,
        points: withdrawals.points,
        status: withdrawals.status,
        note: withdrawals.note,
        requestedAt: withdrawals.requestedAt,
        settledAt: withdrawals.settledAt,
        transferReference: withdrawals.transferReference,
        payoutName: withdrawals.payoutName,
        payoutLast4: withdrawals.payoutLast4,
        payoutIfsc: withdrawals.payoutIfsc,
      })
      .from(withdrawals)
      .where(eq(withdrawals.status, 'requested'))
      .orderBy(withdrawals.requestedAt)
      .limit(limit);
  }

  async getFullSettings() {
    const [row] = await this.database
      .select({
        isRedemptionPausedGlobally: settings.isRedemptionPausedGlobally,
        pointsPerApprovedListing: settings.pointsPerApprovedListing,
        withdrawalThresholdPoints: settings.withdrawalThresholdPoints,
      })
      .from(settings)
      .limit(1);

    if (!row) throw new Error('referral.settings has no row');

    return row;
  }

  async updateSettings(
    patch: { isRedemptionPausedGlobally?: boolean; withdrawalThresholdPoints?: number },
    updatedBy: string,
  ) {
    const [row] = await this.database
      .update(settings)
      .set({ ...patch, updatedAt: new Date(), updatedBy })
      .returning({
        isRedemptionPausedGlobally: settings.isRedemptionPausedGlobally,
        pointsPerApprovedListing: settings.pointsPerApprovedListing,
        withdrawalThresholdPoints: settings.withdrawalThresholdPoints,
      });

    if (!row) throw new Error('referral.settings update matched no row');

    return row;
  }

  async updateAgent(code: string, patch: { isRedemptionBlocked?: boolean; isRemoved?: boolean }) {
    const [row] = await this.database
      .update(agents)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(agents.code, code))
      .returning({ code: agents.code });

    if (!row) return null;

    const [balance] = await this.database
      .select()
      .from(agentBalances)
      .where(eq(agentBalances.code, code))
      .limit(1);

    if (!balance) return null;

    return {
      agentName: balance.agentName,
      approvedListings: Number(balance.approvedListings),
      balancePoints: Number(balance.balancePoints),
      code: balance.code,
      isApproved: balance.isApproved,
      isRedemptionBlocked: balance.isRedemptionBlocked,
      isRemoved: balance.isRemoved,
      lifetimeEarnedPoints: Number(balance.lifetimeEarnedPoints),
    };
  }

  /** The agent this account is, and its payout account masked, if any. */
  async findPayoutAccount(userId: string) {
    const [row] = await this.database
      .select({
        code: agents.code,
        accountName: agents.payoutAccountName,
        accountLast4: agents.payoutAccountLast4,
        ifsc: agents.payoutIfsc,
        updatedAt: agents.payoutDetailsUpdatedAt,
      })
      .from(agents)
      .where(eq(agents.userId, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * Saves the account, already sealed, and runs `afterWrite` in the same
   * transaction: telling the agent can never be lost while the change sticks.
   *
   * `isAccountActive` runs first, in the transaction, and takes the account
   * lock deletion takes: a save racing a deletion cannot write the details
   * back after they were erased. Null, and nothing written, when it says no.
   */
  async setPayoutAccount(
    agentCode: string,
    account: { accountName: string; accountLast4: string; ifsc: string; sealed: string },
    isAccountActive: (tx: Executor) => Promise<boolean>,
    afterWrite?: (tx: Executor) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      if (!(await isAccountActive(tx))) return null;

      const [row] = await tx
        .update(agents)
        .set({
          payoutAccountName: account.accountName,
          payoutAccountLast4: account.accountLast4,
          payoutIfsc: account.ifsc,
          payoutAccountEnc: account.sealed,
          payoutDetailsUpdatedAt: sql`now()`,
          updatedAt: new Date(),
        })
        .where(eq(agents.code, agentCode))
        .returning({ updatedAt: agents.payoutDetailsUpdatedAt });

      if (!row?.updatedAt) throw new Error(`No agent ${agentCode} to save a payout account on`);
      await afterWrite?.(tx);
      return row.updatedAt;
    });
  }

  /** The account a still-pending withdrawal is to be paid to, sealed. */
  async findWithdrawalPayout(id: string) {
    const [row] = await this.database
      .select({
        agentCode: withdrawals.agentCode,
        accountName: withdrawals.payoutName,
        ifsc: withdrawals.payoutIfsc,
        sealed: withdrawals.payoutAccountEnc,
      })
      .from(withdrawals)
      .where(
        and(eq(withdrawals.id, id), eq(withdrawals.status, 'requested'), isNotNull(withdrawals.payoutAccountEnc)),
      )
      .limit(1);

    return row ?? null;
  }

  async findPendingWithdrawal(id: string) {
    const [row] = await this.database
      .select({
        id: withdrawals.id,
        agentCode: withdrawals.agentCode,
        points: withdrawals.points,
        status: withdrawals.status,
      })
      .from(withdrawals)
      .where(and(eq(withdrawals.id, id), eq(withdrawals.status, 'requested')))
      .limit(1);

    return row ?? null;
  }

  /**
   * Settles a request, and on rejection returns the points.
   *
   * The refund is a new positive ledger entry, never a deletion of the original
   * debit: the ledger is append-only, and the record of money that was asked
   * for and refused is exactly the history a dispute needs.
   */
  async settleWithdrawal(
    id: string,
    status: 'paid' | 'rejected',
    settledBy: string,
    note: string | undefined,
    refund: { agentCode: string; points: number } | null,
    transferReference: string | null = null,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(withdrawals)
        // A settled withdrawal no longer needs the full number: what stays is
        // the payment record (name, last four, IFSC, the bank's reference).
        .set({ note, settledAt: new Date(), settledBy, status, transferReference, payoutAccountEnc: null })
        .where(and(eq(withdrawals.id, id), eq(withdrawals.status, 'requested')))
        .returning({
          id: withdrawals.id,
          points: withdrawals.points,
          status: withdrawals.status,
          note: withdrawals.note,
          requestedAt: withdrawals.requestedAt,
          settledAt: withdrawals.settledAt,
          transferReference: withdrawals.transferReference,
        });

      if (!row) return null;

      if (status === 'rejected' && refund) {
        await tx.insert(ledgerEntries).values({
          agentCode: refund.agentCode,
          // 'refund', not 'earn'. An earn means a listing was approved, so it is
          // held to the configured award amount and must name that listing —
          // returning 2400 points as an earn is rejected by the database, which
          // is exactly how this bug surfaced.
          entryType: 'refund',
          points: refund.points,
          withdrawalId: id,
          note: `Withdrawal rejected — ${refund.points} points returned`,
        });
      }

      return row;
    });
  }
}

/**
 * Maps the database's refusal onto the reason the UI shows.
 *
 * Walks the cause chain: drizzle wraps the driver error, so `message` is only
 * "Failed query: insert into ..." and the trigger's actual complaint — the part
 * that says WHY — sits on `cause`. Reading just the top message classified
 * every rejection as unknown and turned a correct refusal into a 500.
 */
function classifyAwardFailure(error: unknown): AwardRejection {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current instanceof Error && depth < 5; depth += 1) {
    parts.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }
  const message = parts.join(' | ') || String(error);

  if (/duplicate key|ledger_one_award_per_listing/i.test(message)) return 'already_awarded';
  if (/own listing/i.test(message)) return 'self_referral';
  if (/is removed/i.test(message)) return 'agent_removed';
  if (/not approved/i.test(message)) return 'agent_not_approved';

  throw error instanceof Error ? error : new Error(message);
}
