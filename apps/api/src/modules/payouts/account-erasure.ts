import { eq, sql } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { ledgerEntries } from './payouts.schema.js';

/**
 * What the platform still owes this seller, in paise: every sale, less every
 * payout, plus adjustments. Above zero blocks deleting the account, because
 * there would be nobody left to send it to. The ledger itself is kept for tax.
 */
export async function unpaidSellerBalancePaise(db: Executor, sellerId: string): Promise<number> {
  const [row] = await db
    .select({ owed: sql<string>`coalesce(sum(${ledgerEntries.amountPaise}), 0)` })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.sellerId, sellerId));

  return Number(row?.owed ?? 0);
}
