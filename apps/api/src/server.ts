import cluster from 'node:cluster';

import { workerCount } from './platform/runtime/workers.js';

/**
 * Starts the API on more than one CPU core.
 *
 * Node runs JavaScript on one core, so a replica with eight vCPUs used one.
 * With WEB_CONCURRENCY above 1 this process forks that many copies of the API
 * and the operating system shares the port between them. Unset — local
 * development, tests — it simply runs the API in this process.
 *
 * Each copy holds its own database pool, Redis connection and rate-limit
 * counters; those are sized by the same count, so a replica's totals do not
 * grow with it (see workerCount's callers).
 */

/** A copy that keeps dying is a bug, not bad luck: let Railway restart the replica. */
const MAX_CRASHES = 5;
const CRASH_WINDOW_MS = 60_000;
const RESTART_DELAY_MS = 1_000;

const workers = workerCount();

if (workers > 1 && cluster.isPrimary) {
  let isStopping = false;
  const crashes: number[] = [];

  for (let i = 0; i < workers; i += 1) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    if (isStopping) return;
    const now = Date.now();
    crashes.push(now);
    while (crashes.length > 0 && now - (crashes[0] as number) > CRASH_WINDOW_MS) crashes.shift();
    process.stderr.write(
      `API process ${worker.process.pid} exited (${signal ?? code}); ${crashes.length} in the last minute\n`,
    );
    if (crashes.length >= MAX_CRASHES) {
      process.stderr.write(
        'API processes keep crashing; stopping so the platform restarts the replica\n',
      );
      process.exit(1);
    }
    setTimeout(() => cluster.fork(), RESTART_DELAY_MS).unref();
  });

  // A deploy sends SIGTERM: pass it on so each copy finishes what it is doing.
  const stop = (signal: NodeJS.Signals) => {
    isStopping = true;
    for (const worker of Object.values(cluster.workers ?? {})) worker?.process.kill(signal);
    cluster.disconnect(() => process.exit(0));
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
} else {
  await import('./main.js');
}
