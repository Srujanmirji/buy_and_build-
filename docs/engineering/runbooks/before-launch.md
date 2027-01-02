# Before launch: steps only the owner can do

These need an account, a password or a payment that the code does not have. Do
them in this order, and write the date beside each one when it is done.

## 1. Save the two sealing keys (today)

`IDENTITY_NUMBER_KEY` and `PAYOUT_ACCOUNT_KEY` are what make stored PANs and
bank account numbers readable. A backup holds only the sealed values, so if the
Railway project is lost and the keys were only there, those numbers are gone.

1. Open the API service's variables in Railway and copy both values into the
   team's password manager.
2. Ask a second person to confirm that they can open the entry and that it
   matches.
3. If either one is not set on Railway, create it with `openssl rand -base64 32`,
   save it in the password manager first, then set it. Never replace a key that
   is already set.

Done: 31 December 2026: both keys saved in a password manager; a second person
still has to confirm.

## 2. Protect the backups

Today one storage key can write and delete every backup.

1. Cloudflare → R2 → the backup bucket → **Settings** → **Bucket lock rules**:
   add a rule for the prefix `postgres/` that keeps objects for 30 days. A
   locked file cannot be deleted or overwritten by the backup key.
2. Check that the backup key is an **Object Read & Write** token for this one
   bucket only. A key with admin rights could remove the lock. R2 has no
   write-only key.
3. Create a second token, **Object Read only**, for this bucket. Add it to the
   GitHub secrets `BACKUP_R2_READ_ACCESS_KEY_ID` and
   `BACKUP_R2_READ_SECRET_ACCESS_KEY`. The restore drill and the freshness check
   use it as soon as both exist. Run both once to see that they pass.

4. Cloudflare → the same bucket → **Settings** → **Object lifecycle rules**:
   delete objects under `postgres/` after 31 days, one day past the lock. Then
   set the GitHub repository variable `BACKUP_EXPIRY_BY_R2` to `true`, and the
   workflow stops deleting old backups itself.
5. Encrypt the dumps, so a stolen storage key reads nothing. On since 1 January
   2027: the repository variable `BACKUP_PUBLIC_KEY` locks each new backup, and
   the secret `BACKUP_PRIVATE_KEY` lets the restore drill open it. The owner
   keeps the private key. Never delete it: without it no locked backup can be
   opened.
   [restore.md](restore.md) says how to use it. Backups made before then stay
   unencrypted until they expire, 30 days after they were made.

   To replace the pair, on a trusted computer:

   ```bash
   gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'BnB backups' rsa3072 cert,sign,encrypt never
   gpg --armor --export 'BnB backups' > backup-public.asc
   gpg --armor --export-secret-keys 'BnB backups' > backup-private.asc
   ```

   Save `backup-private.asc` somewhere safe **first**, and keep the old key until
   the last backup made for it has expired. Put the text of each file in its
   setting above, then delete both files and the key from that computer. Run the
   **Database backup** workflow and then the **Restore drill**.

Done: the 30-day lock and encryption on 1 January 2027, the 31-day clean-up rule
on 2 January 2027.

## 3. Turn on point-in-time recovery

On since 1 January 2027. Railway's Postgres copies every change to a storage
bucket of its own, so the database can be put back to almost any moment since
then, up to about 4 weeks back. Turning it on restarted Postgres once; the API
answered errors for about 6 seconds.

1. Practise one restore into a new service ([restore.md](restore.md), "Go back
   to a chosen moment"), write it in the drill table, then delete the copy.
2. Look at it once a month: `railway postgres pitr status --service Postgres`.
   "Archiver" must say healthy and "Restorable up to" must be recent. Nothing
   raises an alarm when it stops.
3. Before any `railway config apply`, read the plan. Stop if it would delete a
   bucket or a `WAL_ARCHIVE_*` variable: `.railway/railway.ts` was written
   before this was on and names neither.

The 6-hourly dumps stay: they are the copy that does not depend on Railway.

Done: turned on 1 January 2027. Practice restore the same day: the copy was
ready in 71 seconds and its counts matched that evening's dump.

## 4. Keep a second copy of uploaded files

Listing photos and identity documents exist only in the uploads bucket, and R2
has no object versioning.

1. Create a second private bucket, with its own token that the API never gets.
2. Run a nightly `rclone sync` from the uploads bucket to `current/` in the new
   one, with `--backup-dir` set to a dated folder under `removed/`, so that a
   deleted or overwritten file is moved aside instead of lost.
3. Add a lifecycle rule that deletes `removed/` objects after 30 days, so that
   erased accounts' files leave the copy too.

Do not put a bucket lock on the uploads bucket: account deletion has to be able
to remove files.

Done:

## 5. Close the public door to Postgres

Postgres is reachable from the internet, because the backup runs on GitHub.

1. Create an account that can only read, and use it for the backup:
   ```sql
   CREATE ROLE backup_reader LOGIN PASSWORD '<a long random password>';
   GRANT pg_read_all_data TO backup_reader;
   ```
2. Set the GitHub secret `BACKUP_DATABASE_URL` to that account on the public
   proxy address, ending in `?sslmode=require`, so the connection is always
   encrypted. Run the backup and then the restore drill.
3. In a quiet hour, change the main password: Railway → Postgres → **Settings**
   → **Connection** → **Read and write** → **Regenerate**. Railway changes the
   variable and redeploys the services that refer to it, and the site is down
   for about a minute and a half. The page then shows the new password in plain
   text, so close it before taking a screenshot. Do not change it with
   `ALTER USER`: the variable would keep the old value. Afterwards check the
   site, run the **Database backup** workflow, and update the password manager
   and any laptop that uses it. **Read-only** on the same page has its own
   password, which the backup uses: after changing that one, update the GitHub
   secret `BACKUP_DATABASE_URL`.

`sslmode=require` encrypts but does not check the server's certificate. Checking
it needs the certificate to be given to `db-backup.yml`. The lasting fix is to
run the backup as a Railway cron service on the private network and then remove
`tcpProxies` from `.railway/railway.ts`. Neither has been done.

Done: the backup has used Railway's read-only account since 1 January 2027. Main
password changed on 2 January 2027.

## 6. Make sure someone hears the alarm

1. Every alarm opens a GitHub issue assigned to one person, and GitHub emails
   them. That person is the owner of the repository, or the GitHub login in the
   repository variable `ALERT_GITHUB_USER`. A company account cannot be
   assigned an issue, so set the variable before moving the repository to one.
   For a second person: GitHub → **Watch** → **Custom** → **Issues**.
2. One time each day, sign in on the live website and in the app with a phone
   the team owns, and note the result. The **Sign-in page check** workflow only
   sees that the page loads and that a request for a code reaches a server set
   up to send one: not an expired SMS template or an empty balance.
3. The freshness check runs on GitHub's scheduler too. GitHub starts scheduled
   runs late, and switches them off in a public repository that has had no
   activity for 60 days. An uptime or cron monitor outside GitHub that checks
   the bucket would not share either weakness.
4. Set up an outside uptime monitor on four addresses, every five minutes,
   emailing the team. Any answer that is not 2xx means down.
   - the home page of the website
   - `/v1/premium` on the website: does the website reach the API and its
     database (the home page does not ask either)
   - `/health` on the API: is it up, database included
   - `/health/recent` on the API: have requests been failing or slow in the
     last five minutes

   UptimeRobot's free plan allows commercial use and needs no card (its pricing
   page, read 29 Dec 2026).

5. In the Railway dashboard, add monitors for CPU, memory and disk. They need
   the Pro plan
   ([Railway's docs](https://docs.railway.com/observability/explorer-and-dashboards)).

Done:

## 7. Time one full restore

The load of a dump has been timed (3 seconds on 23 December 2026). The whole
recovery has not. On a scratch Railway project, follow [restore.md](restore.md)
from step 1 to step 10 and write the total minutes in its drill table. Do the
same once for [rebuild-railway.md](rebuild-railway.md).

Done:
