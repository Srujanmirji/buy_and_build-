/**
 * Runs this checkout's new migrations over a database the previous release
 * built and filled, and fails when one of them fails, is passed over, or changes
 * how many rows an existing table holds.
 *
 *   E2E_DATABASE_URL=postgres://... node scripts/check-migrations-on-data.mjs <previous-release-dir>
 *
 * The previous release's apps/api/scripts/e2e-database.mjs does the building:
 * it drops and recreates `bb_e2e`, and refuses any server but this machine.
 * A change of row counts that is meant carries `-- rows-ok: <reason>` in one
 * of the new migrations.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIONS = 'apps/api/db/migrations';
const DEFAULT_SERVER = 'postgres://localhost:5432/postgres';

/** What differs between two `{ 'schema.table': rows }` maps. New tables are not a difference. */
export function changedCounts(before, after) {
  return Object.entries(before)
    .filter(([table, rows]) => after[table] !== rows)
    .map(([table, rows]) =>
      after[table] === undefined
        ? `${table}: ${rows} rows before, the table is gone`
        : `${table}: ${rows} rows before, ${after[table]} after`,
    );
}

/** The `-- rows-ok:` reason in a migration, or null. */
export function reasonFor(sql) {
  return /^--[ \t]*rows-ok:[ \t]*(\S.*)$/m.exec(sql)?.[1].trim() ?? null;
}

/**
 * What is wrong between the journal and the number of migrations a database
 * says it has. Drizzle applies a migration only when it is newer than the last
 * one applied, so one generated on a branch before another landed is passed
 * over in silence, and only on a database that already has the other.
 */
export function journalProblems(entries, applied) {
  const outOfOrder = entries.flatMap((entry, index) => {
    const before = entries[index - 1];
    return before && entry.when <= before.when
      ? [
          `${entry.tag} is not newer than ${before.tag}, so a database that has ${before.tag} skips it. Generate it again on the latest base branch.`,
        ]
      : [];
  });
  return applied === entries.length
    ? outOfOrder
    : [
        ...outOfOrder,
        `The journal lists ${entries.length} migrations and the database has ${applied}.`,
      ];
}

/** How many migrations the database has, and the rows in each of its tables. */
async function readDatabase(url) {
  const { default: pg } = await import('pg');
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  const migrations = await db.query(
    'select count(*)::int as applied from drizzle.__drizzle_migrations',
  );
  const counts = {};
  const tables = await db.query(
    `select format('%I.%I', table_schema, table_name) as name from information_schema.tables
      where table_type = 'BASE TABLE'
        and table_schema not in ('pg_catalog', 'information_schema', 'drizzle')
      order by 1`,
  );
  for (const { name } of tables.rows) {
    const result = await db.query(`select count(*)::int as rows from ${name}`);
    counts[name] = result.rows[0].rows;
  }
  await db.end();
  return { applied: migrations.rows[0].applied, counts };
}

/** Runs a step that can reach only the scratch database, whatever this shell has set. */
function run(args, cwd, { server, target }) {
  const { status } = spawnSync(process.execPath, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      E2E_DATABASE_URL: server,
      DATABASE_URL: target,
      // apps/api/db/drizzle.config.ts takes this one first.
      DATABASE_PUBLIC_URL: target,
    },
  });
  if (status !== 0) throw new Error(`Failed: node ${args.join(' ')}`);
}

async function main(previous) {
  if (!previous) throw new Error('Usage: check-migrations-on-data.mjs <previous-release-dir>');
  const server = process.env.E2E_DATABASE_URL ?? DEFAULT_SERVER;
  const scratch = new URL(server);
  scratch.pathname = '/bb_e2e';
  const target = scratch.toString();
  if (!existsSync(join(previous, 'node_modules'))) {
    symlinkSync(join(ROOT, 'node_modules'), join(previous, 'node_modules'));
  }

  run(['scripts/e2e-database.mjs'], join(previous, 'apps/api'), { server, target });
  const { applied, counts: before } = await readDatabase(target);
  run(
    [join(ROOT, 'node_modules/drizzle-kit/bin.cjs'), 'migrate', '--config=db/drizzle.config.ts'],
    join(ROOT, 'apps/api'),
    { server, target },
  );
  const after = await readDatabase(target);

  const journal = JSON.parse(readFileSync(join(ROOT, MIGRATIONS, 'meta/_journal.json'), 'utf8'));
  const skipped = journalProblems(journal.entries, after.applied);
  if (skipped.length > 0) throw new Error(skipped.join('\n'));

  const old = new Set(readdirSync(join(previous, MIGRATIONS)));
  const added = readdirSync(join(ROOT, MIGRATIONS)).filter(
    (name) => name.endsWith('.sql') && !old.has(name),
  );
  const rows = Object.values(before).reduce((sum, count) => sum + count, 0);
  process.stdout.write(`${after.applied - applied} new migrations ran over ${rows} rows.\n`);
  const changes = changedCounts(before, after.counts);
  if (changes.length === 0) return;

  process.stdout.write(`${changes.join('\n')}\n`);
  const reasons = added
    .map((name) => reasonFor(readFileSync(join(ROOT, MIGRATIONS, name), 'utf8')))
    .filter(Boolean);
  if (reasons.length === 0) {
    process.stdout.write(
      "::error::Row counts changed and no new migration says '-- rows-ok: <reason>'.\n",
    );
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`Expected: ${reasons.join('; ')}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv[2] && resolve(process.argv[2]));
}
