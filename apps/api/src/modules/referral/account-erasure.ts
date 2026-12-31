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

/** What staff see in place of the agent's name, on the record that is kept. */
const ERASED_NAME = 'Deleted account';

/**
 * Closes the agent's record: their name and payout bank account are erased. The
 * code stays, because the ledger and withdrawals refer to it, but is no longer
 * approved, so the database refuses it any new award. Not marked removed: staff
 * can undo that, and it would stop points being returned too.
 *
 * Settled withdrawals keep the payment record (last four, IFSC, the bank's
 * reference) for tax, but not the name. Pending ones cannot exist here: unpaid
 * money blocks deleting the account.
 */
export async function eraseReferralAccount(db: Executor, userId: string): Promise<void> {
  const [agent] = await db
    .update(agents)
    .set({
      agentName: ERASED_NAME,
      isApproved: false,
      payoutAccountName: null,
      payoutAccountEnc: null,
      payoutAccountLast4: null,
      payoutIfsc: null,
      payoutAccountNumber: null,
      updatedAt: new Date(),
    })
    .where(eq(agents.userId, userId))
    .returning({ code: agents.code });
  if (!agent) return;

  await db
    .update(withdrawals)
    .set({ payoutName: null, payoutAccountEnc: null })
    .where(eq(withdrawals.agentCode, agent.code));
}
