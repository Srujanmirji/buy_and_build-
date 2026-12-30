import type {
  ListingReportReceipt,
  ReportListingRequest,
  ReportedListingSummary,
  ResolveListingReportsRequest,
  ResolveListingReportsResult,
} from '@buybuild/contracts/types';

import type { AuditRepository } from '../../admin/audit.repository.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { listingPaused, listingRestored, listingTakenDown } from '../../notifications/review-messages.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { reviewMedia, toPublicListing } from '../listings/listings.service.js';
import { REPORTS_TO_HIDE, type ListingReportsRepository } from './listing-reports.repository.js';
import { MAX_OPEN_REPORTS } from '../../reports/subject-reports.js';

type Repository = Pick<ListingReportsRepository, 'listOpen' | 'listReviewed' | 'report' | 'resolve'>;

/**
 * Buyers reporting listings, and admins deciding what the reports were worth.
 *
 * The threshold is the whole design. One report can be a grudge or a
 * competitor; three from different signed-in accounts — each a verified phone
 * number — is a pattern worth hiding a listing for while someone looks. The
 * listing is hidden, never deleted, so a wrong pile-on costs the poster a few
 * hours, not their listing.
 */
export class ListingReportsService {
  constructor(
    private readonly repository: Repository,
    private readonly audit?: Pick<AuditRepository, 'record'>,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    /** Drops the listing's cached public reads once a hide or take-down has committed. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  async report(
    listingCode: string,
    reporterUserId: string,
    input: ReportListingRequest,
  ): Promise<ListingReportReceipt> {
    const result = await this.repository.report(
      {
        listingCode,
        reporterUserId,
        reason: input.reason,
        note: input.note?.trim() || null,
      },
      REPORTS_TO_HIDE,
      async (tx, listing) => {
        await this.notifications?.record(tx, listingPaused(listing));
      },
    );

    if (result.outcome === 'hidden') await this.forgetPublic?.(listingCode);

    switch (result.outcome) {
      case 'not_found':
        throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
      case 'own_listing':
        throw new BadRequestError('CANNOT_REPORT_OWN_LISTING', 'You cannot report your own listing');
      case 'already_reported':
        return { status: 'already_reported' };
      // Hidden or not, the reporter hears the same thing: whether their report
      // tipped it over is not theirs to know.
      default:
        return { status: 'received' };
    }
  }

  async openReports(): Promise<ReportedListingSummary[]> {
    const open = (await this.repository.listOpen()).slice(0, MAX_OPEN_REPORTS);
    const { rows, media } = await this.repository.listReviewed(open.map((row) => row.listingId));

    return open.map((row) => {
      const listing = rows.find((found) => found.id === row.listingId);
      return {
        listingId: row.listingId,
        listingCode: row.listingCode,
        title: row.title,
        isHidden: row.status === 'under_review',
        openReports: row.openReports,
        reasons: row.reasons,
        notes: row.notes,
        firstReportedAt: row.firstReportedAt.toISOString(),
        // What is being judged: a hidden listing has no page staff could open instead.
        ...(listing ? { details: toPublicListing(listing) } : {}),
        ...reviewMedia(media.filter((item) => item.listingId === row.listingId)),
      };
    });
  }

  async resolve(
    listingId: string,
    body: ResolveListingReportsRequest,
    adminUserId: string,
  ): Promise<ResolveListingReportsResult> {
    const feedback = body.reviewerFeedback?.trim() || null;
    if (body.decision === 'take_down' && feedback === null) {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Taking a listing down needs a customer-safe explanation',
      );
    }

    const result = await this.repository.resolve(
      { listingId, decision: body.decision, resolvedBy: adminUserId, reviewerFeedback: feedback },
      async (tx, change) => {
        if (feedback !== null && body.decision === 'take_down') {
          // The poster reads the reviewer's note in full on their own listings.
          await this.notifications?.record(tx, listingTakenDown({ ...change.listing, reviewerFeedback: feedback }));
        } else if (change.wasHidden) {
          // Only a poster who was told it was paused is told it is back.
          await this.notifications?.record(tx, listingRestored(change.listing));
        }
      },
    );

    if (result === null) {
      throw new NotFoundError('NO_OPEN_REPORTS', 'That listing has no open reports');
    }
    await this.forgetPublic?.(result.listingCode);

    await this.audit?.record({
      action: body.decision === 'dismiss' ? 'listing.reports_dismissed' : 'listing.taken_down_after_reports',
      actorUserId: adminUserId,
      detail: { listingCode: result.listingCode, reportsClosed: result.reportsClosed, reviewerFeedback: feedback },
      subjectType: 'listing',
      subjectId: result.listingCode,
    });

    return {
      listingCode: result.listingCode,
      status: result.status,
      reportsClosed: result.reportsClosed,
    };
  }
}
