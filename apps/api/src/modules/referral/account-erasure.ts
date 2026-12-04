import { and, eq, sql } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { agentBalances, agents, withdrawals } from './referral.schema.js';

/**
 * Referral rewards this agent has not been paid yet, in rupees: the balance
 * still in the ledger plus withdrawals requested and not yet settled (those are
 * already debited from the balance, but the money has not left). Above zero
 * blocks deleting the account. The ledger itself is kept for tax.
 */
export async function unpaidAgentRupees(db: Executor, userId: string): Promise<number> {
  const [agent] = await db
    .select({ code: agents.code })
    .from(agents)
    .where(eq(agents.userId, userId))
    .limit(1);
  if (!agent) return 0;

  const [balance] = await db
    .select({ points: agentBalances.balancePoints })
    .from(agentBalances)
    .where(eq(agentBalances.code, agent.code))
    .limit(1);

  const [pending] = await db
    .select({ points: sql<string>`coalesce(sum(${withdrawals.points}), 0)` })
    .from(withdrawals)
    .where(and(eq(withdrawals.agentCode, agent.code), eq(withdrawals.status, 'requested')));

  return Number(balance?.points ?? 0) + Number(pending?.points ?? 0);
}

/**
 * Referral's part of deleting an account, run inside identity's transaction.
 * The agent is removed, so its code stops resolving and stops earning, and its
 * name and payout bank details go. The code, balance and ledger stay for tax.
 * Safe to run twice.
 */
export async function eraseReferralAccount(tx: Executor, userId: string): Promise<void> {
  await tx
    .update(agents)
    .set({
      agentName: 'Deleted account',
      isRemoved: true,
      payoutAccountName: null,
      payoutAccountNumber: null,
      payoutIfsc: null,
      updatedAt: new Date(),
    })
    .where(eq(agents.userId, userId));
}
