import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

test('the drill warns about a late backup and still fails a stale one', () => {
  const { MAX_AGE_HOURS, LATE_AFTER_HOURS } = workflow('restore-drill.yml').jobs.drill.env;
  const drill = (hours) =>
    spawnSync(process.execPath, [SCRIPT, `${MAX_AGE_HOURS}`, `${LATE_AFTER_HOURS}`], {
      input: line(hoursAgo(hours)),
      encoding: 'utf8',
    });

  const late = drill(20);
  assert.equal(late.status, 0, late.stderr);
  assert.match(late.stderr, /::warning::The newest backup is late/);
  assert.match(late.stdout, /^railway-.*\n$/);
  assert.doesNotMatch(drill(2).stderr, /::warning::/);

  const stale = drill(49);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /::error::/);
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
  assert.ok(steps.some((step) => step.if === 'failure()' && step.run.includes('scripts/open-issue.sh')));
});

test('every month the newest backup is restored, and an issue is opened when that fails', () => {
  const drill = workflow('restore-drill.yml');

  assert.deepEqual(drill.on.schedule, [{ cron: '27 3 2 * *' }]);
  assert.ok('workflow_dispatch' in drill.on, 'it can still be run by hand');
  assert.equal(drill.permissions.issues, 'write');
  const alarm = drill.jobs.drill.steps.find((step) => step.run?.includes('scripts/open-issue.sh'));
  // A run that reaches its time limit is cancelled, not failed.
  assert.equal(alarm?.if, 'failure() || cancelled()');
});

test('an encrypted backup counts, and is named in full', () => {
  const newest = `${hoursAgo(2)}.gpg`;
  const result = run(`${line(hoursAgo(20))}\n${line(newest)}\n`);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${newest}\n`);
});

test('the dump the backup encrypts is the one the drill gets back', (t) => {
  const stepRunning = (steps, text) => steps.find((step) => step.run?.includes(text)).run;
  const encrypt = stepRunning(workflow('db-backup.yml').jobs.backup.steps, '--encrypt');
  const decrypt = stepRunning(workflow('restore-drill.yml').jobs.drill.steps, '--decrypt');

  // Short, because gpg-agent's socket path has a length limit.
  const dir = mkdtempSync('/tmp/bk-');
  const env = { ...process.env, GNUPGHOME: join(dir, 'owner'), RUNNER_TEMP: dir };
  const sh = (script, more = {}) => {
    const result = spawnSync('bash', ['-c', script], {
      cwd: dir,
      env: { ...env, ...more },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  t.after(() => {
    for (const home of ['owner', 'gnupg']) {
      spawnSync('gpgconf', ['--homedir', join(dir, home), '--kill', 'all']);
    }
    rmSync(dir, { recursive: true, force: true });
  });

  // The two commands in runbooks/before-launch.md.
  mkdirSync(env.GNUPGHOME, { mode: 0o700 });
  sh(
    `gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'BnB backups' rsa3072 cert,sign,encrypt never`,
  );
  const publicKey = sh(`gpg --armor --export 'BnB backups'`);
  const privateKey = sh(`gpg --armor --export-secret-keys 'BnB backups'`);

  const file = join(dir, 'railway-2026-12-25T0017Z.sql.gz');
  const githubEnv = join(dir, 'github-env');
  writeFileSync(file, 'the dump');
  sh(encrypt, { FILE: file, PUBLIC_KEY: publicKey, GITHUB_ENV: githubEnv });
  assert.equal(existsSync(file), false, 'the plain dump must not stay to be uploaded');
  assert.equal(readFileSync(githubEnv, 'utf8'), `FILE=${file}.gpg\n`);

  writeFileSync(githubEnv, '');
  sh(decrypt, { FILE: `${file}.gpg`, PRIVATE_KEY: privateKey, GITHUB_ENV: githubEnv });
  assert.equal(readFileSync(githubEnv, 'utf8'), `FILE=${file}\n`);
  assert.equal(readFileSync(file, 'utf8'), 'the dump');
});
