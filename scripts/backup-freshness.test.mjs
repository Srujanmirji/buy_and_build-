import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';

import { newestBackup } from './backup-freshness.mjs';

const SCRIPT = fileURLToPath(new URL('./backup-freshness.mjs', import.meta.url));
const workflow = (name) =>
  load(readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8'));

const name = (date) => `railway-${date.toISOString().slice(0, 16).replace(':', '')}Z.sql.gz`;
const line = (file) => `2026-12-25 03:00:00    5242880 ${file}`;
const hoursAgo = (hours) => name(new Date(Date.now() - hours * 3_600_000));
const run = (listing) =>
  spawnSync(process.execPath, [SCRIPT, '12'], { input: listing, encoding: 'utf8' });

test('the newest backup is the latest by the time in its name, whatever the order', () => {
  const listing = [
    line('railway-2026-12-24T1817Z.sql.gz'),
    line('railway-2026-12-25T0017Z.sql.gz'),
    line('railway-2026-12-23T2130Z.sql.gz'),
    line('notes.txt'),
  ].join('\n');

  assert.deepEqual(newestBackup(listing), {
    name: 'railway-2026-12-25T0017Z.sql.gz',
    takenAt: new Date('2026-12-25T00:17:00Z'),
  });
});

test('a recent backup passes and its name is the only thing on stdout', () => {
  const newest = hoursAgo(2);
  const result = run(`${line(hoursAgo(20))}\n${line(newest)}\n`);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${newest}\n`);
});

test('a backup older than the limit fails', () => {
  const result = run(line(hoursAgo(13)));

  assert.equal(result.status, 1);
  assert.match(result.stderr, /13 hours old/);
});

test('an empty bucket fails', () => {
  const result = run('');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /No backup/);
});

test('backups run every 6 hours and are kept for 30 days', () => {
  const backup = workflow('db-backup.yml');

  assert.deepEqual(backup.on.schedule, [{ cron: '17 */6 * * *' }]);
  assert.equal(backup.jobs.backup.env.KEEP_DAYS, 30);
});

test('a schedule of its own checks the newest backup is under 12 hours old', () => {
  const freshness = workflow('backup-freshness.yml');
  const steps = freshness.jobs.check.steps;

  assert.ok(freshness.on.schedule.length > 0);
  assert.equal(freshness.permissions.issues, 'write');
  assert.ok(steps.some((step) => step.run?.includes('scripts/backup-freshness.mjs 12')));
  assert.ok(steps.some((step) => step.if === 'failure()' && step.run.includes('gh issue create')));
});
