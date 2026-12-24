/**
 * Runs the previous release's API tests on this checkout's migrations: the old
 * code on the new schema, as it is during a deploy and after a rollback.
 *
 *   node scripts/check-previous-tests.mjs <base-ref> <previous-release-dir>
 *
 * An old test that a new migration breaks on purpose is named in it, in full,
 * with `-- previous-test-breaks: <the test's name>`. Nothing is skipped: every
 * test runs, and this fails unless the tests that failed are exactly the named
 * ones. Only migrations added since the base are read, so a note stops counting
 * once it is merged.
 *
 * The default export is the test runner's reporter that lists the failures.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIONS = 'apps/api/db/migrations';
const THIS_FILE = fileURLToPath(import.meta.url);

/** One JSON line for each failed test, and one when the whole run has ended. */
export default async function* report(source) {
  for await (const { type, data } of source) {
    // A parent fails because its child did, and the child is already listed.
    const isOwnFailure = data.details?.error?.failureType !== 'subtestsFailed';
    if (type === 'test:fail' && isOwnFailure && !data.todo) {
      yield `${JSON.stringify({ failed: data.name })}\n`;
    }
    if (type === 'test:summary' && !data.file) {
      yield `${JSON.stringify({ passed: data.counts.passed })}\n`;
    }
  }
}

/** The tests a migration says it breaks. */
export function brokenTests(sql) {
  return [...sql.matchAll(/^--[ \t]*previous-test-breaks:[ \t]*(\S.*)$/gm)].map((m) => m[1].trim());
}

/** Runs `command ...before <reporters> ...after` and names the tests that failed. */
export function runTests(command, before, after, options) {
  const folder = mkdtempSync(join(tmpdir(), 'test-failures-'));
  const list = join(folder, 'failures.jsonl');
  try {
    const { status } = spawnSync(
      command,
      [
        ...before,
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        `--test-reporter=${THIS_FILE}`,
        `--test-reporter-destination=${list}`,
        ...after,
      ],
      options,
    );
    const lines = readLines(list);
    const failed = lines.flatMap((line) => (line.failed === undefined ? [] : [line.failed]));
    const passed = lines.find((line) => line.passed !== undefined)?.passed;
    const isUnexplained = failed.length === 0 && (status !== 0 || passed === 0);
    if (passed === undefined || isUnexplained) {
      throw new Error(`The test run did not finish (exit code ${status}).`);
    }
    return failed;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function readLines(file) {
  try {
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** Why the run does not pass. Each name excuses one failure. */
export function problems(failed, named) {
  const left = [...named];
  const unexpected = failed.filter((name) => {
    const at = left.indexOf(name);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  return [
    ...unexpected.map((name) => `Failed on the new schema: ${name}`),
    ...left.map((name) => `Named by a migration, but no failing test has this name: ${name}`),
  ];
}

function main(base, previous) {
  if (!base || !previous) {
    throw new Error('Usage: check-previous-tests.mjs <base-ref> <previous-release-dir>');
  }
  const named = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=A', `${base}...HEAD`, '--', `${MIGRATIONS}/*.sql`],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean)
    .flatMap((file) => brokenTests(readFileSync(join(ROOT, file), 'utf8')));

  // Its tests build their database from the migrations folder.
  cpSync(join(ROOT, MIGRATIONS), join(previous, MIGRATIONS), { recursive: true });
  const failed = runTests(join(ROOT, 'scripts/run-backend-tests.sh'), [], [], {
    cwd: join(previous, 'apps/api'),
    stdio: 'inherit',
  });

  const found = problems(failed, named);
  for (const problem of found) process.stdout.write(`::error::${problem}\n`);
  if (found.length > 0) process.exitCode = 1;
  else {
    process.stdout.write(
      `Every old test passed, but for ${named.length} named by a new migration.\n`,
    );
    for (const name of named) process.stdout.write(`  Failed as expected: ${name}\n`);
  }
}

if (process.argv[1] === THIS_FILE)
  main(process.argv[2], process.argv[3] && resolve(process.argv[3]));
