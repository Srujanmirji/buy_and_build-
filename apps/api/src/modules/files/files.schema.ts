import { pgSchema, text, timestamp } from 'drizzle-orm/pg-core';

export const filesSchema = pgSchema('files');

/**
 * Stored files whose row is gone and whose bytes may not be. A key is written
 * here in the transaction that drops the last reference to it, so a failed or
 * interrupted delete is tried again rather than forgotten (file-deletions.ts).
 */
export const fileDeletions = filesSchema.table('file_deletions', {
  storageKey: text('storage_key').primaryKey(),
  queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().defaultNow(),
  /** When the sweep last failed on it; the least recently tried go first. */
  triedAt: timestamp('tried_at', { withTimezone: true }).notNull().defaultNow(),
});
