import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { changedCounts, journalProblems, reasonFor } from './check-migrations-on-data.mjs';

const before = { 'a.users': 3, 'a.posts': 2 };

test('the same rows in the same tables is no change, and a new table is not one', () => {
  assert.deepEqual(changedCounts(before, { ...before, 'a.new': 5 }), []);
});

test('lost rows, added rows and a lost table are changes', () => {
  assert.deepEqual(changedCounts(before, { 'a.users': 1 }), [
    'a.users: 3 rows before, 1 after',
    'a.posts: 2 rows before, the table is gone',
  ]);
  assert.deepEqual(changedCounts(before, { ...before, 'a.posts': 4 }), [
    'a.posts: 2 rows before, 4 after',
  ]);
});

test('a rows-ok line gives the reason, and an empty one gives none', () => {
  assert.equal(reasonFor('-- rows-ok: removes duplicates\nDELETE FROM a;'), 'removes duplicates');
  assert.equal(reasonFor('-- rows-ok:   \nDELETE FROM a;'), null);
  assert.equal(reasonFor('DELETE FROM a;'), null);
});

const entry = (tag, when) => ({ tag, when });

test('a journal in time order, every migration of it applied, has no problem', () => {
  assert.deepEqual(journalProblems([entry('0001_a', 10), entry('0002_b', 20)], 2), []);
});

test('a migration older than the one before it is a problem: an existing database skips it', () => {
  for (const when of [10, 9]) {
    const [problem, ...rest] = journalProblems([entry('0001_a', 10), entry('0002_b', when)], 2);
    assert.match(problem, /0002_b is not newer than 0001_a/);
    assert.deepEqual(rest, []);
  }
});

test('a migration that was not applied is a problem', () => {
  assert.deepEqual(journalProblems([entry('0001_a', 10), entry('0002_b', 20)], 1), [
    'The journal lists 2 migrations and the database has 1.',
  ]);
});

test('the checked-in journal is in time order', () => {
  const file = new URL('../apps/api/db/migrations/meta/_journal.json', import.meta.url);
  const { entries } = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(journalProblems(entries, entries.length), []);
});

test('every database a step could choose is the scratch one', () => {
  const previous = mkdtempSync(join(tmpdir(), 'previous-release-'));
  try {
    mkdirSync(join(previous, 'node_modules'));
    mkdirSync(join(previous, 'apps/api/scripts'), { recursive: true });
    // Stands in for the previous release's builder: says what it was given, and stops.
    writeFileSync(
      join(previous, 'apps/api/scripts/e2e-database.mjs'),
      'console.log(process.env.DATABASE_PUBLIC_URL, process.env.DATABASE_URL); process.exit(1);',
    );
    const script = fileURLToPath(new URL('./check-migrations-on-data.mjs', import.meta.url));
    const { stdout, status } = spawnSync(process.execPath, [script, previous], {
      encoding: 'utf8',
      env: {
        ...process.env,
        E2E_DATABASE_URL: 'postgres://localhost:1/postgres',
        DATABASE_PUBLIC_URL: 'postgres://live.invalid:5432/live',
        DATABASE_URL: 'postgres://live.invalid:5432/live',
      },
    });
    assert.equal(status, 1);
    const scratch = 'postgres://localhost:1/bb_e2e';
    assert.equal(stdout.trim(), `${scratch} ${scratch}`);
  } finally {
    rmSync(previous, { recursive: true, force: true });
  }
});
