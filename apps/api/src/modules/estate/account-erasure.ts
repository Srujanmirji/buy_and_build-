import { and, eq, inArray, notInArray } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import {
  buyerRequirements,
  listingDocuments,
  listingMedia,
  listingReports,
  listings,
  pageReports,
  projectMedia,
  projects,
  requirementReports,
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
 * Photos, floor plans, video, voice-over and documents on any of their listings
 * and projects are deleted, and their storage keys returned for identity to
 * remove after commit. A YouTube link goes with them.
 *
 * The listings' private addresses, unit numbers and second numbers are cleared
 * too, in any status, and so is the
 * erased person's number wherever another poster named it as their second
 * number. `phone` is the account's real number, read before identity
 * anonymises it.
 *
 * Safe to run twice: every statement is a delete or an update to the same end.
 */
export async function eraseEstateAccount(tx: Executor, userId: string, phone: string): Promise<string[]> {
  const now = new Date();

  // Every file goes, on archived listings too. Before the drafts: deleting one
  // cascades to its rows, and the files' keys would be lost with them.
  // Whatever else writes media takes identity's account lock first, so it waits
  // for this and then finds the account gone (account-lock.ts).
  const theirListings = tx.select({ id: listings.id }).from(listings).where(eq(listings.postedByUserId, userId));
  const documents = await tx
    .delete(listingDocuments)
    .where(inArray(listingDocuments.listingId, theirListings))
    .returning({ storageKey: listingDocuments.storageKey });
  const media = await tx
    .delete(listingMedia)
    .where(inArray(listingMedia.listingId, theirListings))
    .returning({ storageKey: listingMedia.storageKey });

  await tx.delete(shortlistedListings).where(eq(shortlistedListings.userId, userId));
  await tx.delete(savedSearches).where(eq(savedSearches.userId, userId));
  // What they were looking for (its responses go with it), and what they said to other buyers.
  await tx.delete(buyerRequirements).where(eq(buyerRequirements.userId, userId));
  await tx.delete(requirementResponses).where(eq(requirementResponses.responderUserId, userId));
  await tx.delete(listingReports).where(eq(listingReports.reporterUserId, userId));
  await tx.delete(pageReports).where(eq(pageReports.reporterUserId, userId));
  // Reports about their requirements and responses went with those rows above.
  await tx.delete(requirementReports).where(eq(requirementReports.reporterUserId, userId));

  await tx.delete(listings).where(and(eq(listings.postedByUserId, userId), eq(listings.status, 'draft')));
  await tx
    .update(listings)
    .set({ secondaryPhone: null, videoUrl: null, exactAddressPrivate: null, unitNoPrivate: null })
    .where(eq(listings.postedByUserId, userId));
  await tx.update(listings).set({ secondaryPhone: null }).where(eq(listings.secondaryPhone, phone));

  await tx
    .update(listings)
    .set({ status: 'archived', updatedAt: now })
    .where(and(eq(listings.postedByUserId, userId), notInArray(listings.status, ['draft', 'archived'])));

  // Drafts and projects sent back for changes were not public, and may lack the
  // RERA number an archived one must have (projects_rera_check).
  await tx
    .update(projects)
    .set({ status: 'archived', updatedAt: now })
    .where(
      and(
        eq(projects.postedByUserId, userId),
        notInArray(projects.status, ['draft', 'changes_required', 'archived']),
      ),
    );
  const projectImages = await tx
    .delete(projectMedia)
    .where(
      inArray(
        projectMedia.projectId,
        tx.select({ id: projects.id }).from(projects).where(eq(projects.postedByUserId, userId)),
      ),
    )
    .returning({ storageKey: projectMedia.storageKey });

  return [...documents, ...media, ...projectImages].flatMap(({ storageKey }) => storageKey ?? []);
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
