import { monitorEventLoopDelay } from 'node:perf_hooks';

import type { Logger } from 'pino';

/** The parts of a pg Pool this reads; a Pool fits as it is. */
export interface PoolGauge {
  readonly totalCount: number;
  readonly idleCount: number;
  readonly waitingCount: number;
}

export interface RuntimeStats {
  eventLoopP99Ms: number;
  eventLoopMaxMs: number;
  poolSize: number;
  poolIdle: number;
  poolWaitingPeak: number;
}

const REPORT_EVERY_MS = 15_000;
const SAMPLE_POOL_EVERY_MS = 250;
const NS_PER_MS = 1e6;

/**
 * Logs, every 15 s per process, the two numbers that say where a busy API is
 * stuck: how late the event loop runs (CPU) and how many queries waited for a
 * database connection (the pool). Railway's CPU graph is a sampled average and
 * cannot show either. Returns a stop function.
 */
export function startRuntimeStats(
  logger: Logger,
  pool: PoolGauge,
  everyMs = REPORT_EVERY_MS,
): () => void {
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  let waitingPeak = 0;

  const sample = setInterval(() => {
    waitingPeak = Math.max(waitingPeak, pool.waitingCount);
  }, SAMPLE_POOL_EVERY_MS);

  const report = setInterval(() => {
    const stats: RuntimeStats = {
      eventLoopP99Ms: round(loop.percentile(99) / NS_PER_MS),
      eventLoopMaxMs: round(loop.max / NS_PER_MS),
      poolSize: pool.totalCount,
      poolIdle: pool.idleCount,
      poolWaitingPeak: Math.max(waitingPeak, pool.waitingCount),
    };
    logger.info(stats, 'runtime stats');
    loop.reset();
    waitingPeak = 0;
  }, everyMs);

  sample.unref();
  report.unref();
  return () => {
    clearInterval(sample);
    clearInterval(report);
    loop.disable();
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
