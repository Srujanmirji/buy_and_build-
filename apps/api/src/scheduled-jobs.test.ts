import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import pino from 'pino';

import { startScheduledJobs, type ScheduledJobServices } from './scheduled-jobs.js';

const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

/** Minutes after the start at which each task must run, over the first 25 hours. */
function expected(first: number, every: number): number[] {
  const at = first === every ? [] : [first];
  for (let minute = every; minute <= 25 * HOUR; minute += every) at.push(minute);
  return at;
}

const SCHEDULE: Record<string, number[]> = {
  reconcileMemberships: expected(10, 10),
  reconcilePayments: expected(10, 10),
  reconcileRefunds: expected(10, 10),
  reconcileUnappliedRefunds: expected(10, 10),
  expireUnpaidOrders: expected(5, DAY),
  expireListings: expected(10, DAY),
  savedSearchAlerts: expected(2, HOUR),
  purgeSignIns: expected(5, DAY),
  sweepUploads: expected(15, HOUR),
  sweepFileDeletions: expected(20, HOUR),
};

/** Every task reports when it ran, then fails as `fail` does. */
function services(ran: (name: string) => void, fail: () => Promise<never>): ScheduledJobServices {
  const task = (name: string) => () => {
    ran(name);
    return fail();
  };
  return {
    billing: { reconcile: task('reconcileMemberships') },
    orders: {
      reconcilePendingPayments: task('reconcilePayments'),
      expireUnpaidOrders: task('expireUnpaidOrders'),
    },
    refunds: { reconcilePendingRefunds: task('reconcileRefunds') },
    unappliedPayments: { reconcileRefunds: task('reconcileUnappliedRefunds') },
    estate: { expireStaleListings: task('expireListings') },
    savedSearches: { runAlerts: task('savedSearchAlerts') },
    identity: { purgeExpiredSignIns: task('purgeSignIns') },
    sweepUploads: task('sweepUploads'),
    sweepDeletions: task('sweepFileDeletions'),
  };
}

async function run(t: TestContext, isProduction: boolean, fail: () => Promise<never>) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ran: Record<string, number[]> = {};
  const errors: string[] = [];
  let minute = 0;
  const logger = pino(
    { level: 'error' },
    { write: (line: string) => errors.push((JSON.parse(line) as { msg: string }).msg) },
  );
  startScheduledJobs({
    isProduction,
    logger,
    services: services((name) => (ran[name] ??= []).push(minute), fail),
  });
  for (minute = 1; minute <= 25 * HOUR; minute += 1) {
    t.mock.timers.tick(MINUTE_MS);
    // setImmediate is not mocked: this lets each run, and its failure, settle.
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { ran, errors };
}

test('each task runs at its first time and interval, though every run rejects', async (t) => {
  const { ran, errors } = await run(t, true, () => Promise.reject(new Error('database is down')));

  assert.deepEqual(ran, SCHEDULE);
  assert.equal(errors.length, Object.values(SCHEDULE).flat().length, 'every failure is logged');
});

test('a task that throws before it returns a promise stops nothing', async (t) => {
  const { ran } = await run(t, true, () => {
    throw new Error('not a rejected promise');
  });

  assert.deepEqual(ran, SCHEDULE);
});

test('nothing is scheduled outside production', async (t) => {
  const { ran } = await run(t, false, () => Promise.reject(new Error('never run')));

  assert.deepEqual(ran, {});
});
