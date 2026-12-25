import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { queueFileDeletion } from '../../files/file-deletions.js';
import { lockApplicant } from '../../identity/lock-applicant.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import { listingDocuments, listings } from '../estate.schema.js';
import { hasRoomForMedia, lockMediaQuota } from '../listings/media-quota.js';

/** What a poster can be asked to show. Mirrors the table's check constraint. */
export const DOCUMENT_KINDS = ['ownership_proof', 'agent_authorization'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export function isDocumentKind(value: string): value is DocumentKind {
  return (DOCUMENT_KINDS as readonly string[]).includes(value);
}

const SELECT_DOCUMENT = {
  id: listingDocuments.id,
  kind: listingDocuments.kind,
  fileName: listingDocuments.fileName,
  uploadedAt: listingDocuments.uploadedAt,
};

export class ListingDocumentsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** A listing's code and who posted it, for telling them what staff decided. */
  async findCodeAndPoster(listingId: string) {
    const [row] = await this.database
      .select({ listingCode: listings.listingCode, postedByUserId: listings.postedByUserId })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    return row ?? null;
  }

  /** Runs `tell` under the poster's account lock, unless they have deleted their account. */
  async tellPoster(userId: string, tell: (tx: Executor) => Promise<unknown>): Promise<void> {
    await this.database.transaction(async (tx) => {
      // The rule for telling an applicant: 'rejected' is the decision it never refuses.
      const { canBeTold } = await lockApplicant(tx, userId, 'rejected');
      if (canBeTold) await tell(tx);
    });
  }

  /** The code staff and the audit log know a listing by. Null if there is no such listing. */
  async findListingCode(listingId: string): Promise<string | null> {
    const [row] = await this.database
      .select({ listingCode: listings.listingCode })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    return row?.listingCode ?? null;
  }

  async listForListing(listingId: string) {
    return this.database
      .select(SELECT_DOCUMENT)
      .from(listingDocuments)
      .where(eq(listingDocuments.listingId, listingId))
      .orderBy(desc(listingDocuments.uploadedAt));
  }

  /**
   * One document per kind per listing: a second ownership proof replaces the
   * first rather than leaving a reviewer to guess which one counts.
   *
   * Returns the replaced file's key, if there was one, so the caller can
   * delete the bytes after the row is safely pointing at the new file.
   */
  async put(input: {
    fileName: string;
    kind: DocumentKind;
    listingId: string;
    postedByUserId: string;
    sizeBytes: number;
    storageKey: string;
  }): Promise<
    | { document: Awaited<ReturnType<ListingDocumentsRepository['listForListing']>>[number]; replacedKey: string | null }
    | 'over_quota'
  > {
    const { postedByUserId, ...row } = input;
    return this.database.transaction(async (tx) => {
      await lockMediaQuota(tx, postedByUserId);
      const [existing] = await tx
        .select({ id: listingDocuments.id, storageKey: listingDocuments.storageKey, sizeBytes: listingDocuments.sizeBytes })
        .from(listingDocuments)
        .where(
          and(
            eq(listingDocuments.listingId, input.listingId),
            eq(listingDocuments.kind, input.kind),
          ),
        )
        .for('update');
      // A replaced file's bytes go, so they do not count against the new one.
      if (!(await hasRoomForMedia(tx, postedByUserId, row.sizeBytes - (existing?.sizeBytes ?? 0)))) return 'over_quota';

      // A new or replaced document has not been checked: the badge waits for a moderator again,
      // so the listing goes back to the queue, live or not as it was. A rejected one is not in the queue
      // and keeps its review date: that is what holds back the poster's next listing (recentlyTakenDown).
      await tx
        .update(listings)
        .set({
          isVerified: false,
          reviewedAt: sql`case when ${listings.status} = 'rejected' then ${listings.reviewedAt} end`,
          updatedAt: new Date(),
        })
        .where(eq(listings.id, input.listingId));

      if (existing) {
        const [updated] = await tx
          .update(listingDocuments)
          .set({
            storageKey: input.storageKey,
            sizeBytes: input.sizeBytes,
            fileName: input.fileName,
            uploadedAt: new Date(),
          })
          .where(eq(listingDocuments.id, existing.id))
          .returning(SELECT_DOCUMENT);

        await queueFileDeletion(tx, [existing.storageKey]);
        return { document: updated!, replacedKey: existing.storageKey };
      }

      const [inserted] = await tx
        .insert(listingDocuments)
        .values({
          listingId: input.listingId,
          kind: input.kind,
          storageKey: input.storageKey,
          sizeBytes: input.sizeBytes,
          fileName: input.fileName,
        })
        .returning(SELECT_DOCUMENT);

      return { document: inserted!, replacedKey: null };
    });
  }

  /** The file, with who posted the listing it belongs to — the access check. */
  async findFile(documentId: string) {
    const [row] = await this.database
      .select({
        storageKey: listingDocuments.storageKey,
        fileName: listingDocuments.fileName,
        kind: listingDocuments.kind,
        postedByUserId: listings.postedByUserId,
        listingCode: listings.listingCode,
      })
      .from(listingDocuments)
      .innerJoin(listings, eq(listings.id, listingDocuments.listingId))
      .where(eq(listingDocuments.id, documentId))
      .limit(1);

    return row ?? null;
  }

  async countForListing(listingId: string): Promise<number> {
    const [row] = await this.database
      .select({ value: sql<number>`count(*)::int` })
      .from(listingDocuments)
      .where(eq(listingDocuments.listingId, listingId));

    return row?.value ?? 0;
  }

  /**
   * The badge itself.
   *
   * Returns null when there is no such listing, so the caller answers 404
   * rather than reporting a change that did not happen.
   */
  async setVerified(listingId: string, isVerified: boolean) {
    const [row] = await this.database
      .update(listings)
      .set({ isVerified, updatedAt: new Date() })
      .where(eq(listings.id, listingId))
      .returning({
        id: listings.id,
        listingCode: listings.listingCode,
        isVerified: listings.isVerified,
      });

    return row ?? null;
  }
}
