import { and, eq, inArray, isNull } from 'drizzle-orm';

import { sellerReports, sellers } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';

/**
 * The shop reports' part of deleting an account: the ones they sent go, and
 * open ones about their own shop are closed, as there is no shop left to act
 * on. Safe to run twice.
 */
export async function eraseSellerAccount(tx: Executor, userId: string): Promise<void> {
  await tx.delete(sellerReports).where(eq(sellerReports.reporterUserId, userId));
  await tx
    .update(sellerReports)
    .set({ resolvedAt: new Date(), resolution: 'dismissed' })
    .where(
      and(
        isNull(sellerReports.resolvedAt),
        inArray(
          sellerReports.sellerId,
          tx.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, userId)),
        ),
      ),
    );
}
