# Rebuilding the Railway project from zero

Use this if the Railway project is lost or damaged beyond repair. The targets are the ones in [restore.md](restore.md): back within 4 hours, and lose at most 1 hour of data. Meeting the 4 hours needs these steps timed once on a scratch project (**not timed yet**; write the time here). Point-in-time recovery, which the 1 hour needs, lives inside the project: if the project is gone, the newest dump in R2 is what you restore, and it is up to about 6 hours old, and more when GitHub starts the run late.

You need:

- the Railway CLI, logged in to the team workspace
- every secret listed in [ENVIRONMENT.md](../ENVIRONMENT.md), and the `APPLE_IAP_*` and `GOOGLE_PLAY_*` settings it does not list ([KEYS.md](../KEYS.md)), from the team's password manager
- the newest backup in the R2 backup bucket (see [restore.md](restore.md))

## Steps

1. **Create an empty project**, and link this repository to it from the repo root:

   ```bash
   railway init
   ```

   Give it the name `powerful-enthusiasm`, so it matches `project(...)` in `.railway/railway.ts`, or change the name there.

2. **Create the resources.** This makes the API, the website, Postgres, Redis and both volumes:

   ```bash
   railway config plan
   ```

   Read the plan. It should only create resources. Then run:

   ```bash
   railway config apply
   ```

3. **Set the variables** in the dashboard, service by service, from ENVIRONMENT.md:
   - Set `DATABASE_URL` as a reference to `${{Postgres.DATABASE_URL}}`, and `REDIS_URL` to `${{Redis.REDIS_URL}}`. Don't paste the URLs.
   - Set the website's `VITE_*` values before its first build. They are compiled into it.

4. **Restore the data.** Follow [restore.md](restore.md) to load the newest dump into the new Postgres through its public proxy URL, and do its last steps too: they point the backups at the new database.

5. **Deploy.** Deploy the API first. Its pre-deploy step applies any migrations newer than the dump. Then deploy the website.

6. **Point traffic at it.**
   - Give both services a public domain: Railway → the service → Settings → Networking → **Generate Domain**, for the API and the website. `railway.ts` does not create them, so a rebuilt project has none until you do this.
   - Update the GitHub Actions values in ENVIRONMENT.md: `BACKUP_DATABASE_URL`, `SMOKE_API_URL` and `SMOKE_WEB_URL`.
   - Update the Google Cloud domain allow-list if the domains changed.
   - Update the Cashfree webhook URL if the API's domain changed, and the website domain whitelisted for checkout if the website's changed. Set `WEB_ORIGIN` on the API to the website's new address.

7. **Check it.**
   - Run the smoke workflow.
   - Sign in.
   - Open a listing.
   - Place a test order, if online ordering is open.

## Notes

- Uploaded files are in R2, not on Railway, so they survive the loss of the project. They are only reachable if the R2 keys are set again.
- Railway's generated domains change when a project is rebuilt. A custom domain would avoid the steps in 6.
