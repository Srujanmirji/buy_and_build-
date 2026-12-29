const MINUTE_MS = 60_000;
/** Whole minutes, beside the one in progress, so a check every five minutes cannot miss one. */
const WINDOW_MINUTES = 5;
/** Longer than this before an answer starts is a slow read. */
const SLOW_MS = 2_000;
/** Both of these together, so one bad answer in a quiet hour is not an alarm. */
const MIN_FAILED = 3;
const MIN_FAILED_PERCENT = 5;
const MIN_READS = 20;
/** More than this share being slow is the same as "the 95th percentile is over SLOW_MS". */
const MAX_SLOW_PERCENT = 5;

interface Counts {
  total: number;
  failed: number;
  reads: number;
  slowReads: number;
}

interface AnsweredRequest {
  method: string;
  statusCode: number;
  /** Until the answer started, so a large file on a slow line is not slow. */
  durationMs: number;
}

/**
 * What the last five minutes of requests looked like, for GET /health/recent.
 *
 * ponytail: each process counts its own requests, so a fault confined to one of
 * them shows only when the monitor's call lands there, and in a quiet hour none
 * may reach the minimums; share the counts through Redis if that ever matters.
 */
export class RecentRequests {
  private readonly minutes = new Map<number, Counts>();

  record({ method, statusCode, durationMs }: AnsweredRequest, now = Date.now()): void {
    const minute = Math.floor(now / MINUTE_MS);
    for (const old of this.minutes.keys()) {
      if (old < minute - WINDOW_MINUTES) this.minutes.delete(old);
    }

    const counts = this.minutes.get(minute) ?? { total: 0, failed: 0, reads: 0, slowReads: 0 };
    const isRead = method === 'GET';
    this.minutes.set(minute, {
      total: counts.total + 1,
      failed: counts.failed + (statusCode >= 500 ? 1 : 0),
      reads: counts.reads + (isRead ? 1 : 0),
      slowReads: counts.slowReads + (isRead && durationMs > SLOW_MS ? 1 : 0),
    });
  }

  problem(now = Date.now()): 'ERRORS_HIGH' | 'SLOW' | null {
    const oldest = Math.floor(now / MINUTE_MS) - WINDOW_MINUTES;
    let total = 0;
    let failed = 0;
    let reads = 0;
    let slowReads = 0;
    for (const [minute, counts] of this.minutes) {
      if (minute < oldest) continue;
      total += counts.total;
      failed += counts.failed;
      reads += counts.reads;
      slowReads += counts.slowReads;
    }

    if (failed >= MIN_FAILED && failed * 100 >= total * MIN_FAILED_PERCENT) return 'ERRORS_HIGH';
    if (reads >= MIN_READS && slowReads * 100 > reads * MAX_SLOW_PERCENT) return 'SLOW';
    return null;
  }
}
