import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { agentBalances, agents, ledgerEntries, settings, withdrawals } from './referral.schema.js';

export interface AgentBalance {
  agentName: string;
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

export class ReferralRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * The balance comes from the agent_balances view, which is `sum(points)` over
   * the append-only ledger. There is deliberately no stored balance column to
   * read instead — a number that can drift from its own history is the classic
   * way ledgers start lying.
   */
  async findBalanceByUserId(userId: string): Promise<AgentBalance | null> {
    const [agent] = await this.database
      .select({ code: agents.code })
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
      const [request] = await tx
        .insert(withdrawals)
        .values({ agentCode, points })
        .returning({
          id: withdrawals.id,
          points: withdrawals.points,
          status: withdrawals.status,
          note: withdrawals.note,
          requestedAt: withdrawals.requestedAt,
          settledAt: withdrawals.settledAt,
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
}
