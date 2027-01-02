# Restore the database

Backups: the **Database backup** workflow (`.github/workflows/db-backup.yml`)
writes a full `pg_dump` to the private R2 bucket every 6 hours and keeps 30
days (a Cloudflare rule deletes them after 31,
[before-launch.md](before-launch.md), section 2). A run that fails opens a GitHub
issue. **Backup freshness** looks at the
bucket on its own schedule and opens one when the newest file is 12 hours old or
more, which also catches runs that never started.

## Recovery targets

Be back within **4 hours**, and lose at most **1 hour** of data.

The dumps keep a full copy away from Railway. A restore from one goes back to
when it was taken: up to about 6 hours earlier, and more when GitHub starts the
run late. Meeting the targets needs two more things:

- point-in-time recovery, on since 1 January 2027 and tried that day, for the
  1 hour
  ([before-launch.md](before-launch.md), section 3)
- one full restore from start to finish, timed, for the 4 hours

## Go back to a chosen moment

Use this for a mistake in the data while Railway itself works. It reaches back
about 4 weeks, and never before 1 January 2027, 15:30 UTC.

Follow the steps in the next section, with one change: instead of steps 3 and 4,
open Railway → Postgres → **Backups**, pick the moment just before the mistake
and choose **Restore to this moment**. Or:

```bash
railway postgres pitr restore --service Postgres --at 2027-01-20T08:30:00Z
```

Railway builds a new service beside the live one and does not touch the live
one. The times are UTC. The copy has no point-in-time recovery of its own: if it
becomes the live database, turn that on for it too.

The copy also has the database passwords of that moment. If it becomes the live
database and a password was changed since, change it again
([before-launch.md](before-launch.md), section 5). Any restore to before 2 January
2027, 04:45 UTC needs this.

To read the copy: `railway connect <new service> --environment production`.

To get back only a few rows, copy them from the new service and then delete it.
It holds everyone's data, erased accounts included, so do not leave it running.
Deleting the service leaves its volume behind, with the data on it. Delete both,
by id, and check the names first:

```bash
railway service delete --service <new service id> --environment production
railway volume list
railway volume delete --volume <id of the unattached postgres-restored volume>
```

Railway keeps a deleted volume for two days before it erases it. Until then
`railway volume list --json` shows it with `isPendingDeletion: true`.

## Restore into a new database, never over the live one

1. **Stop writes.** In Railway, open the API service → **Deployments** → the
   active deployment's menu → **Remove**. That stops it; the site shows errors
   until step 7. Merge nothing until then, because a merge deploys the API again.
2. **Note who was erased.** A restore would bring their personal data back.
   When an account is deleted, the API writes `erased-accounts/<user id>` to the
   uploads bucket, which a lost database does not take with it. List them, with
   the `R2_*` values from the API service's variables:

   ```bash
   AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
   AWS_DEFAULT_REGION=auto aws s3 ls "s3://$R2_BUCKET/erased-accounts/" \
     --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" \
     | awk '{print $4}' > ids.txt
   ```

   Use every id: step 6 skips an account the backup already has as erased.

   The list misses any account whose note was not written. Search the API log,
   from the backup time on, for `account deletion: erased`, and add the `userId`
   of each line. That line is logged before the note is written, so it is there
   even when the process was stopped in between; `not recorded for restores`
   marks a write that failed. Railway keeps logs for a limited time, so copy them
   early.

   Neither has accounts deleted before the API began writing them. So if the live
   database still answers, also add these:

   ```sql
   SELECT id FROM identity.users
   WHERE phone LIKE '+999%' AND disabled_at > '<backup time, UTC>';
   ```

   Keep the ids somewhere private (not in the repo or an issue).

   With files on a disk instead of R2 (`FILE_STORAGE` not `r2`), the same list
   is the `erased-accounts` folder under `STORAGE_ROOT`. If files are ever moved
   from disk to R2, copy that folder too: the copy script skips it.

3. **Make a new Postgres** in the Railway project (PostgreSQL 18).
4. **Load the dump** with PostgreSQL 18 tools.

   A file that ends in `.gpg` is encrypted. Get the owner's key
   file. If it holds the key as one line of base64, import it with
   `base64 -d < "<key file>" | gpg --batch --import`; an `.asc` file saved as in
   [before-launch.md](before-launch.md) needs only `gpg --batch --import "<key file>"`.
   When the restore is done, delete the plain dump and your copy of the key,
   never the owner's.

   ```bash
   aws s3 cp "s3://$BUCKET/postgres/<file>.sql.gz.gpg" . --endpoint-url "$R2_ENDPOINT"
   gpg --output <file>.sql.gz --decrypt <file>.sql.gz.gpg
   # An older, unencrypted backup ends in .sql.gz: copy that name and skip gpg.
   gunzip -c <file>.sql.gz | psql "$NEW_DATABASE_URL" -v ON_ERROR_STOP=1
   ```

5. **Check it.** Table count and a few row counts against what you expect
   (`SELECT count(*) FROM identity.users;`, orders, listings), and that the
   newest `created_at` matches the backup time.
6. **Migrate, then re-erase** the accounts from step 2 before anyone can read
   them. The migrations come first: the script erases what today's code
   erases, and an older dump may lack what that needs (for example migration
   0078, which lets erasure blank a reason in service job history; without
   it, erasing anyone with service history fails and rolls back).

   The API is stopped, so run this in a service made for the restore. In the
   Railway project, create a service named `restore-shell` from this repository:
   the API's build command (from `.railway/railway.ts`), start command
   `sleep infinity`, **no public domain**, no pre-deploy command, and a copy of
   the API's variables. It runs none of the API. Once it has deployed:

   ```bash
   railway ssh --service restore-shell
   # inside the container (the new database's private URL is on the new
   # Postgres service's Variables tab):
   cd apps/api
   export DATABASE_URL='<new database private URL>'
   # The migrate config prefers DATABASE_PUBLIC_URL; unset it so this can
   # only reach the new database, never the live one.
   env -u DATABASE_PUBLIC_URL node ../../node_modules/drizzle-kit/bin.cjs migrate --config=db/drizzle.config.ts
   cat > /tmp/ids.txt        # paste the ids from step 2, then Ctrl-D
   node dist/src/scripts/re-erase-accounts.js /tmp/ids.txt
   rm /tmp/ids.txt
   node dist/src/scripts/check-sealed-values.js
   exit
   ```

   The re-erase script erases exactly what account deletion erases and prints
   one line per id. It deletes no files itself. It prints the key of each file it
   found (photos and video, identity documents and service request attachments)
   and queues them all in `files.file_deletions`: the API's hourly sweep deletes
   them from R2, starting about 20 minutes after the API is started in step 7.
   Nothing needs deleting by hand. If you want to look at any of the printed
   files first, do it before step 7.

   The last command opens one sealed PAN of each kind and one payout account,
   without printing them. `DID NOT OPEN` means `IDENTITY_NUMBER_KEY` or
   `PAYOUT_ACCOUNT_KEY` is not the key the data was sealed with: find the right
   one in the password manager before going on. `none stored` means there is
   nothing of that kind to check. Delete `restore-shell` when the restore is over.

7. **Point the API at it.** First look at the ordering switch on the **new**
   database: the restore put it back where it was at the backup time, so ordering
   may be open again after the head admin closed it, or the other way round. Run
   this query, and the `UPDATE` below if you need it, on the new database
   (`psql "$NEW_DATABASE_URL"`, as in step 4), not the old one.

   ```sql
   SELECT is_open, updated_at FROM orders.ordering_settings;
   ```

   If it is wrong, ask the head admin to set it in Admin → Online ordering as
   soon as the API is back. To keep ordering closed until then, run
   `UPDATE orders.ordering_settings SET is_open = false;` now.

   Then set the API service's `DATABASE_URL` to the new
   database (reference variable) and deploy the change. If the API stays
   stopped, choose **Redeploy** on the deployment you removed. The migrations
   were applied in step 6; the pre-deploy step finds nothing left to apply.
8. **Reconcile payments.** Orders placed after the backup are gone from the
   database but their payments exist at Cashfree, and the reconcile job only
   checks orders it still has. In the Cashfree dashboard, list successful
   payments between the backup time and the incident, and refund or re-create
   each order by hand.
9. **Point the backups at the new database.** Until you do, every backup is a
   copy of the abandoned one, and passes. In GitHub → Settings → Secrets and
   variables → Actions, set `BACKUP_DATABASE_URL` to the new database's public
   URL (add a TCP proxy on the new service if it has none). Then run the
   **Database backup** workflow by hand, and after it the **Restore drill**.
10. **Check that the backup is of the new database.** The drill's summary gives
    a table count and a total row count. Run this on the new database and
    compare: the tables must match, and the rows be close (the site is live
    again, so it has moved on a little).
    ```sql
    SELECT count(*) AS tables,
      sum((xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I',
        table_schema, table_name), false, true, '')))[1]::text::bigint) AS rows
    FROM information_schema.tables
    WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema');
    ```
11. Keep the old database, renamed, for a week in case something was missed.
    `.railway/railway.ts` still describes the service named `Postgres`: read
    `railway config plan` before any later apply, and stop if it would delete or
    create a database.

## Drill (every month by itself)

On the 2nd of each month the **Restore drill** workflow loads the newest backup
into a throwaway database on GitHub's runner, never near the live one, and
checks what came back. It opens an issue when that fails. To run it by hand:
GitHub → Actions → **Restore drill** → Run workflow. Do that after any change to
the backups. Its summary gives the line to add below. The load is
only part of a real restore: all the steps above count towards the 4 hours.
The drill warns about a backup 12 hours old or more, and fails on one 48 hours
old or more.

| Date       | Who                         | Backup file                                     | Tables / users rows        | Minutes       |
| ---------- | --------------------------- | ----------------------------------------------- | -------------------------- | ------------- |
| 2026-11-09 | (recorded in db-backup.yml) |                                                 | 44 / — (21,131 rows total) |               |
| 2026-12-23 | Srujanmirji                 | railway-2026-12-23T0548Z.sql.gz                 | 81 tables, 117500 rows     | load took 3 s |
| 2026-12-31 | Srujanmirji                 | railway-2026-12-31T0613Z.sql.gz                 | 85 tables, 117555 rows     | load took 2 s |
| 2027-01-01 | Srujanmirji                 | railway-2027-01-01T1608Z.sql.gz.gpg (encrypted) | 85 tables, 117577 rows     | load took 2 s |
| 2027-01-01 | Srujanmirji                 | point-in-time recovery to 16:08:00 UTC          | 85 tables, 117577 rows     | ready in 71 s |
