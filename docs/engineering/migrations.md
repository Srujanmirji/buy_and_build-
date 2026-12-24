# Database migrations

## How they reach production

Railway runs `drizzle-kit migrate` as the API's **pre-deploy command**
(`.railway/railway.ts`), once per deploy, after the build and before the new
code takes traffic. If a migration fails, the deploy stops there and the old
version keeps serving. Nobody runs `pnpm db:migrate` against production by hand.

While the new version rolls out, the **old code is still serving against the
new schema**. Every migration therefore has to work with the code before it and
the code after it.

## Expand, then contract

A change that removes or reshapes something ships in separate releases:

1. **Expand.** Add the new column, table or index. New columns are nullable or
   have a default. The old code ignores them.
2. **Migrate.** Ship code that writes both shapes and reads the new one.
   Backfill old rows in batches, in a migration or a one-off job.
3. **Contract.** Once no running code reads the old shape (at least one release
   later), drop or rename it.

| Change                                                       | Safe in one release?                | How                                                     |
| ------------------------------------------------------------ | ----------------------------------- | ------------------------------------------------------- |
| Add a nullable column, a table, or an index on a small table | Yes                                 | A large table needs the online build below              |
| Add a `NOT NULL` column                                      | Yes, with a default                 | Otherwise expand, backfill, then `SET NOT NULL`         |
| Rename a column or table                                     | No                                  | Add the new one, dual-write, switch reads, drop the old |
| Change a column's type                                       | No                                  | New column, backfill, switch, drop                      |
| Drop a column or table                                       | Only once no deployed code reads it | Contract step                                           |
| `DELETE` or `TRUNCATE` data                                  | Only with a backup taken first      | See below                                               |

## Locks

All pending migrations run in **one transaction**, so every lock one of them
takes is held until the last one ends. The migration connection sets
`lock_timeout=5s` (`apps/api/db/drizzle.config.ts`): a change that cannot get
its lock in 5 seconds fails the deploy, instead of making every later query on
that table wait behind it. If a deploy fails with `canceling statement due to
lock timeout`, redeploy when the long query or the running backup has finished.

**An index on a large table.** `CREATE INDEX CONCURRENTLY` does not block
writes, but Postgres refuses it inside a transaction, so it cannot be in a
migration. Build it before the release:

1. In `psql` on the production database, outside any transaction:
   `CREATE INDEX CONCURRENTLY IF NOT EXISTS <name> ON <schema.table> (...);`
2. Check that it finished:
   `SELECT indisvalid FROM pg_index WHERE indexrelid = '<schema.name>'::regclass;`
   If it says `f`, run `DROP INDEX CONCURRENTLY <schema.name>;` and start again.
3. Release the schema change, adding `IF NOT EXISTS` to the generated
   `CREATE INDEX`. In production it does nothing; everywhere else it builds the
   index.

**A new CHECK constraint** scans the whole table under a lock that blocks reads.
On a large table, add `NOT VALID` to the generated `ADD CONSTRAINT`, which
checks new rows only, and run `ALTER TABLE ... VALIDATE CONSTRAINT ...` in a
migration of a **later** release (in the same release it is the same
transaction, and the first lock is still held).

## Unsafe migrations need two notes

CI (`scripts/check-destructive-migrations.sh`) fails a pull request that adds a
migration with any of these, unless the file has both of the lines below:

- `DROP TABLE/COLUMN/SCHEMA/TYPE/CONSTRAINT/INDEX/DEFAULT/TRIGGER`, `RENAME`, a
  column type change, `UPDATE`, `TRUNCATE` or `DELETE FROM`;
- a new rule that the running version's writes may break: `SET NOT NULL`,
  `ADD COLUMN ... NOT NULL` without a default, `ADD CONSTRAINT` with `CHECK`,
  `UNIQUE`, `EXCLUDE` or `PRIMARY KEY`, or `CREATE UNIQUE INDEX`. A rule on a
  table made in the same file is fine: nothing running writes to it.

```sql
-- destructive-ok: <link to the backup run taken for this change>
-- rollback-ok: <what the previous version does with the new rows>
```

A migration that only adds rules, and deletes and rewrites nothing, says that in
`destructive-ok` in place of a link.

The second line matters because a rollback keeps the new schema and the new
rows ([runbooks/rollback.md](runbooks/rollback.md)). A change can break nothing
and still mean something else to the old code, as `0112` did.

Before merging a change that deletes or rewrites:

1. Run the **Database backup** workflow by hand (Actions → Database backup → Run
   workflow) and wait for it to pass.
2. Put the run's link in the `destructive-ok` line.
3. Merge. Railway applies it on the next deploy.

If it goes wrong, restore from that backup with
[runbooks/restore.md](runbooks/restore.md).

## Tested against the previous release

A pull request that adds a migration also runs the CI job **Migrations against
the previous release**:

1. It builds a database from the base branch's migrations, adds the rows of that
   branch's `apps/api/scripts/e2e-database.mjs`, then applies the new
   migrations (`scripts/check-migrations-on-data.mjs`). It fails if a migration
   fails on those rows, or if the number of rows in an existing table changes.
   A migration that means to change it carries `-- rows-ok: <reason>`. It also
   fails if a migration was passed over: Drizzle applies one only when it is
   newer than the last one applied, so a migration generated before another
   landed on the base branch never runs on a database that has the other.
   Generate it again on the latest base branch.
2. It runs the base branch's API tests with the new migrations, which is the
   old code on the new schema (`scripts/check-previous-tests.mjs`). An old test
   that a new migration breaks on purpose (say it wrote a value that no released
   code writes) is named in that migration with
   `-- previous-test-breaks: <the test's full name>`. It still runs: the job
   passes only when the tests that fail are exactly the ones named. Check the old
   **code** first: the note is for the test being wrong, not the schema.

The seeded rows are few. Before a migration that rewrites existing rows, also
run it on a copy of the newest backup, in a scratch database that only your
machine can reach, and delete that copy afterwards.
