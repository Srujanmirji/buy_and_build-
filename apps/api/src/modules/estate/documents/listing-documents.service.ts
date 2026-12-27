import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import type { Readable } from 'node:stream';

import type {
  ListingDocument,
  ListingVerificationResult,
  ReviewListingDocumentsResult,
} from '@buybuild/contracts/types';

import type { AuditRepository } from '../../admin/audit.repository.js';
import { logIdentityAccessFirst } from '../../admin/identity-access-log.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripPaperMetadata } from '../../../platform/storage/strip-metadata.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { listingDocumentsReviewed } from '../../notifications/review-messages.js';
import type { EstateRepository } from '../listings/listings.repository.js';
import { STORAGE_QUOTA_PROBLEM } from '../listings/media-quota.js';
import {
  isDocumentKind,
  type DocumentKind,
  type ListingDocumentsRepository,
} from './listing-documents.repository.js';

type Documents = Pick<
  ListingDocumentsRepository,
  | 'countForListing'
  | 'findCodeAndPoster'
  | 'findFile'
  | 'findListingCode'
  | 'listForListing'
  | 'put'
  | 'setVerified'
  | 'tellPoster'
>;
type Listings = Pick<EstateRepository, 'findListingOwner'>;
type Storage = Pick<StorageService, 'read' | 'remove' | 'save'>;

/**
 * Proof of ownership, and the badge it earns.
 *
 * `isVerified` has existed on every listing since the first migration: search
 * filters on it and the card shows it. Nothing could set it. The badge was
 * therefore a promise with no mechanism — which is the same failure as the
 * KYC screen that ticked a box without storing a file.
 *
 * The rule that gives it meaning is in `verify` below: a listing with no
 * document on file cannot be verified. The badge says a person at Buy N Build
 * opened a document, because that is the only way it can be switched on.
 */
export class ListingDocumentsService {
  constructor(
    private readonly documents: Documents,
    private readonly listings: Listings,
    private readonly storage: Storage,
    private readonly audit?: Pick<AuditRepository, 'record'> &
      Partial<Pick<AuditRepository, 'recordBefore'>>,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
  ) {}

  async listMine(listingId: string, userId: string): Promise<ListingDocument[]> {
    await this.ownListing(listingId, userId);
    return this.toContract(await this.documents.listForListing(listingId));
  }

  /**
   * For a reviewer, who is deciding whether the badge is deserved. Logged
   * first, like the identity documents: no record, no list.
   */
  async listForReview(listingId: string, adminUserId: string): Promise<ListingDocument[]> {
    // Under the code, as every other entry about a listing is, so one search
    // finds them all and the entry still names the listing once it is deleted.
    const listingCode = await this.documents.findListingCode(listingId);
    if (listingCode === null) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing.');

    await logIdentityAccessFirst(this.audit ?? {}, {
      action: 'listing.documents_listed',
      actorUserId: adminUserId,
      subjectType: 'listing',
      subjectId: listingCode,
    });
    return this.toContract(await this.documents.listForListing(listingId));
  }

  /**
   * Stores one document against the caller's own listing.
   *
   * Bytes first, row second: the other order can leave a row pointing at a
   * file that was never written, and a reviewer clicking it cannot tell that
   * from a poster who uploaded nothing. A replaced file is deleted after the
   * row points at the new one — wasted bytes beat a broken reference.
   */
  async save(
    listingId: string,
    userId: string,
    kind: string,
    bytes: Buffer,
    contentType: string,
    fileName: string,
  ): Promise<ListingDocument> {
    if (!isDocumentKind(kind)) {
      throw new BadRequestError(
        'UNKNOWN_DOCUMENT_KIND',
        'A listing document is an ownership proof or an agent authorisation.',
      );
    }

    await this.ownListing(listingId, userId);

    const stored = await this.storage.save('listings', stripPaperMetadata(bytes, contentType), contentType);
    const result = await this.documents
      .put({
        listingId,
        postedByUserId: userId,
        kind: kind as DocumentKind,
        storageKey: stored.key,
        sizeBytes: stored.sizeBytes,
        fileName: fileName.slice(0, 160),
      })
      .catch(async (error: unknown) => {
        await this.storage.remove(stored.key);
        throw error;
      });
    if (result === 'over_quota') {
      await this.storage.remove(stored.key);
      throw new ConflictError('STORAGE_QUOTA_EXCEEDED', STORAGE_QUOTA_PROBLEM);
    }
    const { document, replacedKey } = result;

    if (replacedKey) await this.storage.remove(replacedKey);

    return this.toContract([document])[0]!;
  }

  /**
   * The file itself, for the poster or a moderator.
   *
   * Never public, whatever the listing's status: an ownership deed carries a
   * name, an address and often a signature. Every refusal is the same 404, so
   * a document's existence is not confirmed to someone who may not see it.
   */
  async file(
    documentId: string,
    viewer: { id: string; staffRoles: readonly StaffRole[] },
  ): Promise<{ contentType: string; fileName: string; sizeBytes: number; stream: Readable }> {
    const document = await this.documents.findFile(documentId);

    if (!document || (!hasAnyStaffRole(viewer.staffRoles, ['moderator']) && document.postedByUserId !== viewer.id)) {
      throw new NotFoundError('DOCUMENT_NOT_FOUND', 'No such document.');
    }

    // Staff opening someone's deed is logged, and logged first: no record, no
    // file. The poster opening their own is not.
    if (document.postedByUserId !== viewer.id) {
      await logIdentityAccessFirst(this.audit ?? {}, {
        action: 'listing.document_viewed',
        actorUserId: viewer.id,
        subjectType: 'listing_document',
        subjectId: documentId,
        detail: { listingCode: document.listingCode, kind: document.kind },
      });
    }

    const file = await this.storage.read(document.storageKey);
    return { ...file, fileName: document.fileName };
  }

  /**
   * Grants or removes the verified badge.
   *
   * Refusing to verify a listing with nothing on file is the whole point: it
   * is what stops the badge becoming a thing an admin clicks because the
   * listing looks fine.
   */
  async verify(
    listingId: string,
    isVerified: boolean,
    adminUserId: string,
    reason?: string,
  ): Promise<ListingVerificationResult> {
    if (isVerified && (await this.documents.countForListing(listingId)) === 0) {
      throw new BadRequestError(
        'NO_DOCUMENT_TO_CHECK',
        'This listing has no ownership document, so there is nothing to verify.',
      );
    }

    const updated = await this.documents.setVerified(listingId, isVerified);
    if (!updated) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');

    await this.audit?.record({
      action: isVerified ? 'listing.verified' : 'listing.verification_removed',
      actorUserId: adminUserId,
      detail: { listingCode: updated.listingCode, reason },
      subjectType: 'listing',
      subjectId: updated.listingCode,
    });

    return { listingCode: updated.listingCode, isVerified: updated.isVerified };
  }

  /**
   * Staff say the documents are not enough: rejected, or more are needed. The
   * poster is told why, and the decision is written to the audit log. The badge
   * is not touched; taking it away is `verify`.
   */
  async review(
    listingId: string,
    outcome: ReviewListingDocumentsResult['outcome'],
    reason: string,
    adminUserId: string,
  ): Promise<ReviewListingDocumentsResult> {
    const trimmed = reason.trim();
    if (trimmed.length < 3 || trimmed.length > 300) {
      throw new BadRequestError('REASON_REQUIRED', 'Say what the poster needs to know, in 3 to 300 characters.');
    }
    const listing = await this.documents.findCodeAndPoster(listingId);
    if (!listing) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');

    // Audit first: a decision nobody can trace must not reach the poster.
    await this.audit?.record({
      action: outcome === 'rejected' ? 'listing.documents_rejected' : 'listing.documents_more_needed',
      actorUserId: adminUserId,
      detail: { listingCode: listing.listingCode, reason: trimmed },
      subjectType: 'listing',
      subjectId: listing.listingCode,
    });
    const { notifications } = this;
    if (notifications) {
      await this.documents.tellPoster(listing.postedByUserId, (executor) =>
        notifications.record(executor, listingDocumentsReviewed({ ...listing, outcome, reason: trimmed })),
      );
    }

    return { listingCode: listing.listingCode, outcome };
  }

  private toContract(
    rows: { id: string; kind: string; fileName: string; uploadedAt: Date }[],
  ): ListingDocument[] {
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind as DocumentKind,
      fileName: row.fileName,
      uploadedAt: row.uploadedAt.toISOString(),
    }));
  }

  /** Theirs, and still open to changes. A stranger's listing is "not found". */
  private async ownListing(listingId: string, userId: string) {
    const listing = await this.listings.findListingOwner(listingId);

    if (listing === null || listing.postedByUserId !== userId) {
      throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing.');
    }

    return listing;
  }
}
