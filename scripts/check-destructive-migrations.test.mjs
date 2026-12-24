import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./check-destructive-migrations.sh', import.meta.url));
const NOTES = '-- destructive-ok: backup run 1\n-- rollback-ok: the old code ignores it\n';

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A throwaway repository whose HEAD adds one migration after the branch `base`. */
function check(sql, against = 'base') {
  const root = mkdtempSync(join(tmpdir(), 'migration-check-'));
  roots.push(root);
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: root,
      stdio: 'pipe',
    });
  const folder = join(root, 'apps/api/db/migrations');
  mkdirSync(folder, { recursive: true });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  git('branch', 'base');
  writeFileSync(join(folder, '0001_new.sql'), sql);
  git('add', '.');
  git('commit', '-q', '-m', 'new');
  return spawnSync('bash', [SCRIPT, against], { cwd: root, encoding: 'utf8' });
}

const UNSAFE = [
  'ALTER TABLE "a"."b" DROP COLUMN "c";',
  'ALTER TABLE "a"."b" DROP CONSTRAINT "b_check";',
  'DROP INDEX "a"."b_by_c";',
  'ALTER TABLE "a"."b" ADD COLUMN "c" text NOT NULL;',
  'ALTER TABLE "a"."b" ADD COLUMN "is_default" boolean NOT NULL;',
  'UPDATE "a"."b" SET "c" = 1;',
  '  update a.b set c = 1;',
  'SELECT 1; UPDATE "a"."b" SET "c" = 1;',
  `ALTER TABLE "a"."b" ADD CONSTRAINT "b_c_check" CHECK ("a"."b"."c" in ('x')) NOT VALID;`,
  'ALTER TABLE "a"."b" ADD CONSTRAINT "b_c_unique" UNIQUE("c");',
  'ALTER TABLE "a"."b" ADD CONSTRAINT "b_c" EXCLUDE USING gist ("c" WITH =);',
  'ALTER TABLE "a"."b" ADD UNIQUE ("c");',
  'CREATE UNIQUE INDEX "b_by_c" ON "a"."b" USING btree ("c");',
  'CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "b_by_c" ON "a"."b" ("c");',
  'ALTER TABLE "a"."b" ALTER COLUMN "c" DROP DEFAULT;',
  'DROP TRIGGER t ON "a"."b";',
  // A new table in the same file excuses its own index, not another table's.
  'CREATE TABLE "a"."new" ("c" text);\nCREATE UNIQUE INDEX "b_by_c" ON "a"."b" USING btree ("c");',
  'CREATE TABLE "a"."b" ("c" text);\nCREATE UNIQUE INDEX "x" ON "a"."b_old" USING btree ("c");',
];

const SAFE = [
  'ALTER TABLE "a"."b" ADD COLUMN "c" text;',
  `ALTER TABLE "a"."b" ADD COLUMN "c" text DEFAULT 'x' NOT NULL;`,
  'ALTER TABLE "a"."b" ADD CONSTRAINT "f" FOREIGN KEY ("c") REFERENCES "a"."d"("id") ON DELETE cascade ON UPDATE no action;',
  'INSERT INTO "a"."b" ("c") VALUES (1) ON CONFLICT ("c") DO UPDATE SET "c" = 2;',
  'CREATE TRIGGER t BEFORE UPDATE ON "a"."b" FOR EACH ROW EXECUTE FUNCTION f();',
  'ALTER TABLE "a"."b" ADD COLUMN "updated_at" timestamp;',
  '-- UPDATE "a"."b" SET "c" = 1; DROP INDEX x;\nSELECT 1;',
  'ALTER TABLE "a"."b" ADD CONSTRAINT "unique_check_fk" FOREIGN KEY ("c") REFERENCES "a"."d"("id");',
  'CREATE INDEX "b_by_c" ON "a"."b" USING btree ("c");',
  // Nothing already running writes to a table this file creates.
  'CREATE TABLE "a"."new" ("c" text);\nCREATE UNIQUE INDEX "new_by_c" ON "a"."new" USING btree ("c");',
  'CREATE TABLE IF NOT EXISTS "a"."new" ("c" text);\nALTER TABLE "a"."new" ADD CONSTRAINT "n" CHECK ("c" <> \'\');',
];

for (const sql of UNSAFE) {
  test(`stops without notes: ${sql}`, () => {
    assert.equal(check(`${sql}\n`).status, 1);
  });
  test(`passes with both notes: ${sql}`, () => {
    assert.equal(check(`${NOTES}${sql}\n`).status, 0);
  });
}

test('one note of the two is not enough', () => {
  const sql = 'DROP INDEX "a"."b_by_c";\n';
  assert.equal(check(`-- destructive-ok: backup run 1\n${sql}`).status, 1);
  assert.equal(check(`-- rollback-ok: nothing reads it\n${sql}`).status, 1);
});

test('a base that git cannot find is a failure, not a pass', () => {
  assert.notEqual(check('SELECT 1;\n', 'no-such-branch').status, 0);
});

for (const sql of SAFE) {
  test(`leaves alone: ${sql}`, () => {
    const result = check(`${sql}\n`);
    assert.equal(result.status, 0, result.stdout);
  });
}
