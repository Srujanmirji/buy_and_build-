/** More copies than this on one replica would exhaust memory before CPU. */
const MAX_WORKERS = 16;

/**
 * How many copies of the API one replica runs (WEB_CONCURRENCY), 1 when unset
 * or nonsense. Anything sized per process — the database pool, the in-memory
 * rate limits — divides by it, so a replica's totals stay what they were.
 */
export function workerCount(env: Record<string, string | undefined> = process.env): number {
  const asked = Number.parseInt(env.WEB_CONCURRENCY ?? '', 10);
  return Number.isInteger(asked) && asked >= 1 ? Math.min(asked, MAX_WORKERS) : 1;
}

/** One process's share of a per-replica allowance; never below 1. */
export function shareOf(total: number, workers = workerCount()): number {
  return Math.max(1, Math.ceil(total / workers));
}
