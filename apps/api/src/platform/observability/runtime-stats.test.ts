import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import test from 'node:test';

import pino from 'pino';

import { type RuntimeStats, startRuntimeStats } from './runtime-stats.js';

test('reports event-loop delay and the peak of queries waiting for a connection', async () => {
  const reports: RuntimeStats[] = [];
  const logger = pino(
    { level: 'info' },
    { write: (line: string) => reports.push(JSON.parse(line)) },
  );
  const pool = { totalCount: 10, idleCount: 0, waitingCount: 4 };

  const stop = startRuntimeStats(logger, pool, 600);
  try {
    await sleep(300); // the pool sampler sees 4 waiting
    pool.waitingCount = 0;
    const blockedUntil = Date.now() + 120;
    while (Date.now() < blockedUntil); // hold the event loop
    await sleep(400);
  } finally {
    stop();
  }

  const [first] = reports;
  assert.ok(first, 'one report after the interval');
  assert.equal(first.poolSize, 10);
  assert.equal(first.poolWaitingPeak, 4);
  assert.ok(first.eventLoopMaxMs >= 100, `max ${first.eventLoopMaxMs} ms`);
});
