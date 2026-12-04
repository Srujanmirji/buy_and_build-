import { and, eq, notInArray } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { listingReports, listings, pageReports, projects, savedSearches, shortlistedListings } from './estate.schema.js';

/**
 * Estate's part of deleting an account, run inside identity's transaction.
 *
 * What was only theirs goes: the shortlist, saved searches and reports they
 * filed. What they posted comes down but stays on record, archived, because a
 * listing is also what other people's reveals and leads point at. A draft was
 * never public and cannot be archived without a price, so it is left a draft
 * that nobody can reach any more.
 *
 * Safe to run twice: every statement is a delete or an update to the same end.
 */
export async function eraseEstateAccount(tx: Executor, userId: string): Promise<void> {
  const now = new Date();

  await tx.delete(shortlistedListings).where(eq(shortlistedListings.userId, userId));
  await tx.delete(savedSearches).where(eq(savedSearches.userId, userId));
  await tx.delete(listingReports).where(eq(listingReports.reporterUserId, userId));
  await tx.delete(pageReports).where(eq(pageReports.reporterUserId, userId));

  await tx
    .update(listings)
    .set({ status: 'archived', updatedAt: now })
    .where(and(eq(listings.postedByUserId, userId), notInArray(listings.status, ['draft', 'archived'])));

  await tx
    .update(projects)
    .set({ status: 'archived', updatedAt: now })
    .where(and(eq(projects.postedByUserId, userId), notInArray(projects.status, ['draft', 'archived'])));
}
