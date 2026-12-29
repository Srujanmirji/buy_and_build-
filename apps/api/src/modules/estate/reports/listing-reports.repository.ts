import { and, asc, countDistinct, eq, inArray, isNull, notExists } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';

import type { Executor } from '../../notifications/notifications.repository.js';
import {
  COVER_PHOTO_JOIN,
  EstateRepository,
  freshPeriod,
  lockListingOwner,
  SELECT_PUBLIC,
} from '../listings/listings.repository.js';
import { listingMedia, listingReports, listings, type ListingReportReason } from '../estate.schema.js';

/** What the poster is told about, and what the hooks below receive. */
export interface ReportedListing {
  listingCode: string;
  postedByUserId: string;
  title: string;
  reviewerFeedback: string | null;
}

export type ReportOutcome =
  | { outcome: 'not_found' }
  | { outcome: 'own_listing' }
  | { outcome: 'already_reported' }
  | { outcome: 'received' }
  | { outcome: 'hidden' };

/**
 * Reports against listings, and what an admin does about them.
 *
 * Kept apart from EstateRepository, which is already long; it owns the same
 * schema, so the two may share tables.
 */
export class ListingReportsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Records a report, and hides the listing once enough different people
   * have reported it.
   *
   * The listing row is locked before counting, so the reports that cross the
   * threshold together cannot each see one short of it and leave the listing up.
   */
  async report(
    input: {
      listingCode: string;
      note: string | null;
      reason: ListingReportReason;
      reporterUserId: string;
    },
    hideAt: number,
    /** Runs in this transaction when the listing is hidden. */
    onHidden?: (tx: Executor, listing: ReportedListing) => Promise<void>,
  ): Promise<ReportOutcome> {
    return this.database.transaction(async (tx) => {
      await lockListingOwner(tx, eq(listings.listingCode, input.listingCode));
      const [listing] = await tx
        .select({
          id: listings.id,
          listingCode: listings.listingCode,
          postedByUserId: listings.postedByUserId,
          title: listings.title,
          reviewerFeedback: listings.reviewerFeedback,
        })
        .from(listings)
        .where(and(eq(listings.listingCode, input.listingCode), eq(listings.status, 'published')))
        .for('update');

      if (!listing) return { outcome: 'not_found' };
      if (listing.postedByUserId === input.reporterUserId) return { outcome: 'own_listing' };

      const inserted = await tx
        .insert(listingReports)
        .values({
          listingId: listing.id,
          reporterUserId: input.reporterUserId,
          reason: input.reason,
          note: input.note,
        })
        .onConflictDoNothing()
        .returning({ id: listingReports.id });

      if (inserted.length === 0) return { outcome: 'already_reported' };

      // Someone whose earlier report here was dismissed still reaches the admin
      // queue, but no longer counts toward hiding: otherwise the same accounts
      // could hide the listing again the moment an admin puts it back.
      const dismissed = alias(listingReports, 'dismissed');
      const [open] = await tx
        .select({ reporters: countDistinct(listingReports.reporterUserId) })
        .from(listingReports)
        .where(
          and(
            eq(listingReports.listingId, listing.id),
            isNull(listingReports.resolvedAt),
            notExists(
              tx
                .select({ id: dismissed.id })
                .from(dismissed)
                .where(
                  and(
                    eq(dismissed.listingId, listingReports.listingId),
                    eq(dismissed.reporterUserId, listingReports.reporterUserId),
                    eq(dismissed.resolution, 'dismissed'),
                  ),
                ),
            ),
          ),
        );

      if ((open?.reporters ?? 0) < hideAt) return { outcome: 'received' };

      // `under_review` is not `published`, so search and the public page stop
      // showing it at once; the poster still sees it in their own list.
      await tx.update(listings).set({ status: 'under_review' }).where(eq(listings.id, listing.id));
      await onHidden?.(tx, {
        listingCode: listing.listingCode,
        postedByUserId: listing.postedByUserId,
        title: listing.title,
        reviewerFeedback: listing.reviewerFeedback,
      });
      return { outcome: 'hidden' };
    });
  }

  /**
   * What the public page reads of these listings, whatever their status, with
   * their live media: two reads for the whole queue, never one per listing.
   */
  async listReviewed(listingIds: string[]) {
    if (listingIds.length === 0) return { rows: [], media: [] };
    const [rows, media] = await Promise.all([
      this.database
        .select(SELECT_PUBLIC)
        .from(listings)
        .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
        .where(inArray(listings.id, listingIds)),
      new EstateRepository(this.database).listMediaFor(listingIds),
    ]);
    return { rows, media };
  }

  /** Listings with open reports, most-reported first. */
  async listOpen() {
    const rows = await this.database
      .select({
        listingId: listings.id,
        listingCode: listings.listingCode,
        title: listings.title,
        status: listings.status,
        reason: listingReports.reason,
        note: listingReports.note,
        createdAt: listingReports.createdAt,
      })
      .from(listingReports)
      .innerJoin(listings, eq(listings.id, listingReports.listingId))
      .where(isNull(listingReports.resolvedAt))
      .orderBy(asc(listingReports.createdAt))
      // A working maximum: closing reports brings the next ones in.
      .limit(1000);

    const byListing = new Map<
      string,
      {
        listingId: string;
        listingCode: string;
        title: string;
        status: string;
        reasons: Record<ListingReportReason, number>;
        notes: string[];
        firstReportedAt: Date;
        openReports: number;
      }
    >();

    for (const row of rows) {
      const entry = byListing.get(row.listingId) ?? {
        listingId: row.listingId,
        listingCode: row.listingCode,
        title: row.title,
        status: row.status,
        reasons: {
          listed_by_broker: 0,
          sold_or_rented: 0,
          wrong_info: 0,
          not_genuine: 0,
          abusive: 0,
        },
        notes: [],
        firstReportedAt: row.createdAt,
        openReports: 0,
      };
      entry.reasons[row.reason as ListingReportReason] += 1;
      entry.openReports += 1;
      if (row.note) entry.notes.push(row.note);
      byListing.set(row.listingId, entry);
    }

    return [...byListing.values()].sort((a, b) => b.openReports - a.openReports);
  }

  /**
   * Closes every open report on a listing with one decision.
   *
   * Dismissing puts a hidden listing back up; a listing still live because it
   * never reached the threshold simply stays live. Taking down rejects it with
   * a note the poster can read. Null when there was nothing open.
   *
   * Reports outlive the poster's account: closing them on a listing that went
   * down with it still works, but `alsoInTransaction` does not run, as there
   * is nobody left to tell.
   */
  async resolve(
    input: {
      decision: 'dismiss' | 'take_down';
      listingId: string;
      resolvedBy: string;
      reviewerFeedback: string | null;
    },
    /** Runs in this transaction with the listing as it was before, and after. */
    alsoInTransaction?: (
      tx: Executor,
      change: { wasHidden: boolean; listing: ReportedListing },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const isOwnerActive = await lockListingOwner(tx, eq(listings.id, input.listingId));
      const [listing] = await tx
        .select({
          id: listings.id,
          status: listings.status,
          listingCode: listings.listingCode,
          postedByUserId: listings.postedByUserId,
          title: listings.title,
        })
        .from(listings)
        .where(eq(listings.id, input.listingId))
        .for('update');
      if (!listing) return null;

      const closed = await tx
        .update(listingReports)
        .set({
          resolvedAt: new Date(),
          resolvedBy: input.resolvedBy,
          resolution: input.decision === 'dismiss' ? 'dismissed' : 'taken_down',
        })
        .where(and(eq(listingReports.listingId, listing.id), isNull(listingReports.resolvedAt)))
        .returning({ id: listingReports.id });
      if (closed.length === 0) return null;

      const wasHidden = listing.status === 'under_review';
      const status =
        input.decision === 'take_down' ? 'rejected' : wasHidden ? 'published' : listing.status;

      await tx
        .update(listings)
        .set(
          input.decision === 'take_down'
            ? {
                status: 'rejected',
                reviewerFeedback: input.reviewerFeedback,
                reviewedBy: input.resolvedBy,
                reviewedAt: new Date(),
              }
            : // Back up after months hidden: a full new period, not a reminder tomorrow.
              { status, ...(wasHidden ? freshPeriod() : {}) },
        )
        .where(eq(listings.id, listing.id));

      // Deletion archives every listing; a suspended owner's stay as they were,
      // and they are still told, as staff can restore the account.
      const isOwnerDeleted = !isOwnerActive && listing.status === 'archived';
      if (!isOwnerDeleted) {
        await alsoInTransaction?.(tx, {
          wasHidden,
          listing: {
            listingCode: listing.listingCode,
            postedByUserId: listing.postedByUserId,
            title: listing.title,
            reviewerFeedback: input.reviewerFeedback,
          },
        });
      }

      return { listingCode: listing.listingCode, status, reportsClosed: closed.length };
    });
  }
}

/** Kept here so tests and callers agree on the one number that hides a listing. */
export const REPORTS_TO_HIDE = 3;
