import { and, eq, notInArray } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { providerInterests, providerReports, providers } from './trades.schema.js';

/**
 * Trades' part of deleting an account, run inside identity's transaction.
 *
 * The "I'm interested" requests and the reports they sent go. Businesses they listed come
 * down, archived rather than deleted, because leads and service jobs point at
 * them. Service requests, quotes and jobs are kept: they are the record of
 * paid work. Safe to run twice.
 */
export async function eraseTradesAccount(tx: Executor, userId: string): Promise<void> {
  await tx.delete(providerInterests).where(eq(providerInterests.userId, userId));
  await tx.delete(providerReports).where(eq(providerReports.reporterUserId, userId));

  await tx
    .update(providers)
    .set({ status: 'archived' })
    .where(and(eq(providers.postedByUserId, userId), notInArray(providers.status, ['draft', 'archived'])));
}
