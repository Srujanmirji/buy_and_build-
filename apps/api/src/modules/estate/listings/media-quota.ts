import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { listingDocuments, listingMedia, listings } from '../estate.schema.js';

/**
 * What one account may keep in listing media: photos, floor plans, video,
 * voice-over and documents, across every listing and draft it posted. Without
 * a cap, one account could fill the volume or run up the storage bill.
 * Half-uploaded media counts: its bytes are kept. Media an admin removed does
 * not: the owner has no way to delete it, so it must not lock them out.
 */
export const MAX_MEDIA_BYTES_PER_ACCOUNT = 2 * 1024 * 1024 * 1024;

export const STORAGE_QUOTA_PROBLEM =
  'Your listings have reached their storage limit. Remove photos or videos you no longer need, then try again.';

type Tx = Pick<NodePgDatabase, 'execute' | 'select'>;

/**
 * Holds the account's quota for the rest of the transaction, so two uploads
 * at once cannot both see room for one. Take it before any row lock.
 */
export async function lockMediaQuota(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`listing-media-quota:${userId}`}, 0))`);
}

/** Whether `incomingBytes` more still fits; takes the quota lock. Legacy rows with no size count as 0. */
export async function hasRoomForMedia(tx: Tx, userId: string, incomingBytes: number): Promise<boolean> {
  await lockMediaQuota(tx, userId);
  // sum() of integers is bigint, which node-pg returns as a string.
  const [media] = await tx
    .select({ bytes: sql<string>`coalesce(sum(${listingMedia.sizeBytes}), 0)::float8` })
    .from(listingMedia)
    .innerJoin(listings, eq(listings.id, listingMedia.listingId))
    .where(and(eq(listings.postedByUserId, userId), isNull(listingMedia.removedAt)));
  const [documents] = await tx
    .select({ bytes: sql<string>`coalesce(sum(${listingDocuments.sizeBytes}), 0)::float8` })
    .from(listingDocuments)
    .innerJoin(listings, eq(listings.id, listingDocuments.listingId))
    .where(eq(listings.postedByUserId, userId));
  const used = Number(media?.bytes ?? 0) + Number(documents?.bytes ?? 0);
  return used + incomingBytes <= MAX_MEDIA_BYTES_PER_ACCOUNT;
}
