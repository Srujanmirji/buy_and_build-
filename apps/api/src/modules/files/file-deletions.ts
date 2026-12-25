import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { isFileKey, type StorageService } from '../../platform/storage/storage.service.js';
import { fileDeletions } from './files.schema.js';

/** One hour's work. Every delete or replace queues a key, so most are already gone and cost one call. */
const SWEEP_BATCH = 1000;
/** So many in a row and the storage itself is down: each more could wait half a minute for nothing. */
export const FAILURES_BEFORE_STOP = 5;

/**
 * Remembers that these files must go. Pass the transaction that removes or
 * replaces the rows pointing at them, so the two commit together. Anything that
 * is not a key of ours is left out: storage could never delete it.
 */
export async function queueFileDeletion(
  executor: Pick<NodePgDatabase, 'insert'>,
  keys: ReadonlyArray<string | null>,
): Promise<void> {
  const rows = keys
    .filter((key): key is string => key !== null && isFileKey(key))
    .map((storageKey) => ({ storageKey }));
  if (rows.length > 0) await executor.insert(fileDeletions).values(rows).onConflictDoNothing();
}

/**
 * Deletes the queued files and forgets each one that went. Safe on every
 * instance at once: deleting what is already gone is not an error. The rest of
 * the batch waits for the next hour once storage stops answering.
 */
export async function sweepFileDeletions(
  database: Pick<NodePgDatabase, 'select' | 'update' | 'delete'>,
  storage: Pick<StorageService, 'removeNow'>,
  now = new Date(),
) {
  const due = await database
    .select()
    .from(fileDeletions)
    .orderBy(asc(fileDeletions.triedAt))
    .limit(SWEEP_BATCH);

  let removed = 0;
  let failedInARow = 0;
  const failures: Array<{ storageKey: string; queuedAt: Date; error: unknown }> = [];
  for (const { storageKey, queuedAt } of due) {
    const row = eq(fileDeletions.storageKey, storageKey);
    try {
      await storage.removeNow(storageKey);
      await database.delete(fileDeletions).where(row);
      removed += 1;
      failedInARow = 0;
    } catch (error) {
      failures.push({ storageKey, queuedAt, error });
      failedInARow += 1;
      await database.update(fileDeletions).set({ triedAt: now }).where(row);
      if (failedInARow >= FAILURES_BEFORE_STOP) break;
    }
  }
  return { removed, failures };
}

/** `run`, skipped while this process's last call of it is still going. */
export function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let isRunning = false;
  return async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await run();
    } finally {
      isRunning = false;
    }
  };
}
