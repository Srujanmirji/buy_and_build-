# Restore the database

Backups: the **Database backup** workflow (`.github/workflows/db-backup.yml`)
writes a full `pg_dump` to the private R2 bucket every night at 03:00 IST and
keeps 30 days. If a run fails it opens a GitHub issue. Worst case, a restore
from it loses up to a day (RPO 24 h) unless point-in-time recovery is enabled
(see [platform-settings.md](platform-settings.md)).

## Restore into a new database, never over the live one

1. **Stop writes.** Scale the API service to 0 replicas in Railway, or redeploy
   it with maintenance on, so nothing writes while you switch.
2. **Note who was erased since the backup.** If the live database still
   answers, list accounts deleted after the backup was taken. A restore would
   bring their personal data back:
   ```sql
   SELECT id FROM identity.users
   WHERE phone LIKE '+999%' AND disabled_at > '<backup time, UTC>';
   ```
   Save the ids somewhere private (not in the repo or an issue).
3. **Make a new Postgres** in the Railway project (PostgreSQL 18, with PostGIS).
4. **Load the dump** with PostgreSQL 18 tools:
   ```bash
   aws s3 cp "s3://$BUCKET/postgres/<file>.sql.gz" . --endpoint-url "$R2_ENDPOINT"
   gunzip -c <file>.sql.gz | psql "$NEW_DATABASE_URL" -v ON_ERROR_STOP=1
   ```
5. **Check it.** Table count and a few row counts against what you expect
   (`SELECT count(*) FROM identity.users;`, orders, listings), and that the
   newest `created_at` matches the backup time.
6. **Migrate, then re-erase** the accounts from step 2 before anyone can read
   them. The migrations come first: the script erases what today's code
   erases, and an older dump may lack what that needs (for example migration
   0077, which lets erasure blank a reason in service job history; without
   it, erasing anyone with service history fails and rolls back). Put the ids
   in a file, one per line, inside the deployed API container, and run both
   there against the new database (its private URL from the new Postgres
   service's Variables tab):
   ```bash
   railway ssh --service buy_and_build-
   # inside the container:
   cat > /tmp/ids.txt        # paste the ids, then Ctrl-D
   cd apps/api
   export DATABASE_URL='<new database private URL>'
   # The migrate config prefers DATABASE_PUBLIC_URL; unset it so this can
   # only reach the new database, never the live one.
   env -u DATABASE_PUBLIC_URL node ../../node_modules/drizzle-kit/bin.cjs migrate --config=db/drizzle.config.ts
   node dist/src/scripts/re-erase-accounts.js /tmp/ids.txt
   rm /tmp/ids.txt
   exit
   ```
   It erases exactly what account deletion erases and prints one line per id.
   It does not delete files; it prints the keys of the files it found
   (photos and video, identity documents and service request attachments) so
   you can check they are already gone from R2. Deletions before late
   December 2026 left photos and video behind: delete those files by hand.
7. **Point the API at it.** Set the API service's `DATABASE_URL` to the new
   database (reference variable), redeploy, scale back up. The migrations
   were applied in step 6; the pre-deploy step finds nothing left to apply.
8. **Reconcile payments.** Orders placed after the backup are gone from the
   database but their payments exist at Cashfree, and the reconcile job only
   checks orders it still has. In the Cashfree dashboard, list successful
   payments between the backup time and the incident, and refund or re-create
   each order by hand.
9. Keep the old database, renamed, for a week in case something was missed.

## Drill (once before launch, then every quarter)

GitHub → Actions → **Restore drill** → Run workflow. It loads the newest backup
into a throwaway database on GitHub's runner, never near the live one, and
checks what came back. Its summary gives the line to add below. The load is
only part of a real restore (steps 1 to 8 take longer), whose target is under
1 hour (RTO).

| Date       | Who                         | Backup file                     | Tables / users rows        | Minutes       |
| ---------- | --------------------------- | ------------------------------- | -------------------------- | ------------- |
| 2026-11-09 | (recorded in db-backup.yml) |                                 | 44 / — (21,131 rows total) |               |
| 2026-12-23 | Srujanmirji                 | railway-2026-12-23T0548Z.sql.gz | 81 tables, 117500 rows     | load took 3 s |
