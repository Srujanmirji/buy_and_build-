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

## Destructive migrations need a backup first

CI (`scripts/check-destructive-migrations.sh`) fails a pull request that adds a
migration with `DROP TABLE/COLUMN/SCHEMA/TYPE`, `RENAME`, a column type change,
`SET NOT NULL`, `TRUNCATE` or `DELETE FROM`, unless the file has a line:

```sql
-- destructive-ok: <link to the backup run taken for this change>
```

Before merging such a change:

1. Run the **Database backup** workflow by hand (Actions → Database backup → Run
   workflow) and wait for it to pass.
2. Put the run's link in the `destructive-ok` line.
3. Merge. Railway applies it on the next deploy.

If it goes wrong, restore from that backup with
[runbooks/restore.md](runbooks/restore.md).
