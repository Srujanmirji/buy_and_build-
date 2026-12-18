import { and, eq, notInArray } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import {
  buyerRequirements,
  listingReports,
  listings,
  pageReports,
  projects,
  requirementResponses,
  savedSearches,
  shortlistedListings,
} from './estate.schema.js';

/**
 * Estate's part of deleting an account, run inside identity's transaction.
 *
 * What was only theirs goes: the shortlist, saved searches and reports they
 * filed. What they posted comes down but stays on record, archived, because a
 * listing is also what other people's reveals and leads point at. A draft was
 * never public and holds the private address and unit number, so it is deleted.
 * shortcut: a draft's photos stay in storage unreferenced (this runs inside the
 * identity transaction, which cannot remove files); sweep unreferenced keys if that matters.
 *
 * The listings' second numbers are cleared too, in any status, and so is the
 * erased person's number wherever another poster named it as their second
 * number. `phone` is the account's real number, read before identity
 * anonymises it.
 *
 * Safe to run twice: every statement is a delete or an update to the same end.
 */
export async function eraseEstateAccount(tx: Executor, userId: string, phone: string): Promise<void> {
  const now = new Date();

  await tx.delete(shortlistedListings).where(eq(shortlistedListings.userId, userId));
  await tx.delete(savedSearches).where(eq(savedSearches.userId, userId));
  // What they were looking for (its responses go with it), and what they said to other buyers.
  await tx.delete(buyerRequirements).where(eq(buyerRequirements.userId, userId));
  await tx.delete(requirementResponses).where(eq(requirementResponses.responderUserId, userId));
  await tx.delete(listingReports).where(eq(listingReports.reporterUserId, userId));
  await tx.delete(pageReports).where(eq(pageReports.reporterUserId, userId));

  await tx.delete(listings).where(and(eq(listings.postedByUserId, userId), eq(listings.status, 'draft')));
  await tx.update(listings).set({ secondaryPhone: null }).where(eq(listings.postedByUserId, userId));
  await tx.update(listings).set({ secondaryPhone: null }).where(eq(listings.secondaryPhone, phone));

  await tx
    .update(listings)
    .set({ status: 'archived', updatedAt: now })
    .where(and(eq(listings.postedByUserId, userId), notInArray(listings.status, ['draft', 'archived'])));

  await tx
    .update(projects)
    .set({ status: 'archived', updatedAt: now })
    .where(and(eq(projects.postedByUserId, userId), notInArray(projects.status, ['draft', 'archived'])));
}

/**
 * After the erasure commits: drops the cached public reads of every listing the
 * account posted, all now archived. Purging one that was archived long ago costs nothing.
 */
export async function forgetErasedListings(
  db: Executor,
  userId: string,
  forget: (listingCode: string) => Promise<void>,
): Promise<void> {
  const rows = await db
    .select({ listingCode: listings.listingCode })
    .from(listings)
    .where(and(eq(listings.postedByUserId, userId), eq(listings.status, 'archived')));
  for (const { listingCode } of rows) await forget(listingCode);
}
