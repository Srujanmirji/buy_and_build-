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
/** Above each copy's own 10 s grace (main.ts), below the 15 s drain (.railway/railway.ts). */
const STOP_LIMIT_MS = 12_000;

const workers = workerCount();

if (workers > 1 && cluster.isPrimary) {
  let isStopping = false;
  const crashes: number[] = [];

  for (let i = 0; i < workers; i += 1) cluster.fork();

  const running = () => Object.values(cluster.workers ?? {}).filter((w) => w && !w.isDead());

  cluster.on('exit', (worker, code, signal) => {
    if (isStopping) {
      if (running().length === 0) process.exit(0);
      return;
    }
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
    // Not unref'd: with no copy left this timer is all that keeps the process
    // alive, and leaving here would exit 0, which Railway does not restart.
    setTimeout(() => {
      if (!isStopping) cluster.fork();
    }, RESTART_DELAY_MS);
  });

  // A deploy sends SIGTERM: pass it on so each copy finishes what it is doing,
  // and leave only when the last has gone. This is the container's main process,
  // so its exit ends every request still open. (cluster.disconnect returned at
  // once: each copy had already closed its server.)
  const stop = (signal: NodeJS.Signals) => {
    isStopping = true;
    if (running().length === 0) process.exit(0);
    for (const worker of running()) worker?.process.kill(signal);
    setTimeout(() => process.exit(1), STOP_LIMIT_MS).unref();
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
} else {
  await import('./main.js');
}
