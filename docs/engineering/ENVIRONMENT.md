# Environment

Everything production needs that is not in the code. The resources are declared in [`.railway/railway.ts`](../../.railway/railway.ts). The variables are listed here because their values cannot go in the repository.

The "On Railway" column is from `railway config pull` on 9 Dec 2026, which lists each service's variables by name only.

## Resources

All four are in the Railway project `powerful-enthusiasm`, environment `production`, region `asia-southeast1-eqsg3a`.

| Resource         | What                                                                                                                                    | Size                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `buy_and_build-` | The API. 2 replicas, private host `buyandbuild.railway.internal`.                                                                       | default limits              |
| `web`            | The website, server-rendered. 1 replica.                                                                                                | 2 vCPU, 2 GB                |
| `Postgres`       | Railway's Postgres. Private host `postgres.railway.internal`, plus a public TCP proxy on 5432 for the nightly backup and local tools.   | 2 vCPU, 2 GB, 5 GB volume   |
| `Redis`          | Railway's Redis, used as a cache only: no saving to disk, 256 MB max, oldest keys evicted first. Private host `redis.railway.internal`. | 1 vCPU, 2 GB, 500 MB volume |

Outside Railway:

| Resource       | Where         | Used for                                                                  |
| -------------- | ------------- | ------------------------------------------------------------------------- |
| Uploads bucket | Cloudflare R2 | Listing photos and documents, when `FILE_STORAGE=r2`                      |
| Backup bucket  | Cloudflare R2 | Nightly `pg_dump` files, kept 30 days (`.github/workflows/db-backup.yml`) |
| Payments       | Cashfree      | Online checkout and its webhook                                           |
| OTP sign-in    | MSG91         | The website widget and the app's OTP                                      |
| Maps           | Google Cloud  | The map picker and nearby places                                          |

No custom domain is attached to any service in the pull: only Railway's generated domains.

## API (`buy_and_build-`)

| Variable                                                            | On Railway     | Required            | Secret | Purpose                                                                                                                                      |
| ------------------------------------------------------------------- | -------------- | ------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                      | yes            | yes                 | yes    | Postgres connection. Set it as a reference to `${{Postgres.DATABASE_URL}}`.                                                                  |
| `REDIS_URL`                                                         | yes            | no                  | yes    | The cache. Set it as a reference to `${{Redis.REDIS_URL}}`. Without it the API runs uncached.                                                |
| `NODE_ENV`                                                          | yes            | yes                 | no     | `production`.                                                                                                                                |
| `FILE_STORAGE`                                                      | yes            | yes                 | no     | `r2` to keep uploads in R2. Otherwise they go to `STORAGE_ROOT`.                                                                             |
| `STORAGE_ROOT`                                                      | yes            | with disk storage   | no     | Folder for uploads when not on R2. **No volume is attached to the API**, so files written here are lost on redeploy. Production must use R2. |
| `R2_ACCOUNT_ID`, `R2_BUCKET`                                        | yes            | with R2             | no     | The uploads bucket.                                                                                                                          |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                          | yes            | with R2             | yes    | An R2 token scoped to that one bucket, Object Read & Write.                                                                                  |
| `MSG91_AUTH_KEY`                                                    | yes            | for sign-in         | yes    | MSG91 server key. Without it, sign-in answers "unavailable".                                                                                 |
| `MSG91_OTP_TEMPLATE_ID`                                             | **no**         | for app sign-in     | no     | DLT-approved OTP template. Until it is set, the mobile app cannot sign in. The website's widget does not need it.                            |
| `CASHFREE_CLIENT_ID`                                                | **no**         | for online payment  | no     | Cashfree App ID. Without both Cashfree keys, checkout falls back to cash on delivery.                                                        |
| `CASHFREE_CLIENT_SECRET`                                            | **no**         | for online payment  | yes    | Cashfree Secret Key. Authenticates the API and checks webhook signatures.                                                                    |
| `CASHFREE_ENV`                                                      | **no**         | for online payment  | no     | `production` for live money; unset or `sandbox` for testing. Anything else switches Cashfree off, and sandbox is refused on the live server. |
| `WEB_ORIGIN`                                                        | **no**         | no                  | no     | The website's https address. Cashfree sends a buyer back to their orders there if the payment leaves our page.                               |
| `MATERIALS_ORDERING`                                                | **no**         | to sell materials   | no     | `true` lets everyone place and pay for orders. Otherwise only admins can, for testing before launch.                                         |
| `WEB_CONCURRENCY`                                                   | yes            | no                  | no     | API processes per replica. The database pool is shared out between them.                                                                     |
| `DB_POOL_MAX`                                                       | no             | no                  | no     | Overrides the pool size per process. Default: 20, shared across `WEB_CONCURRENCY`.                                                           |
| `LOG_LEVEL`                                                         | no             | no                  | no     | pino level. Default `info`.                                                                                                                  |
| `PORT`                                                              | set by Railway | yes                 | no     | Railway sets it.                                                                                                                             |
| `RAILPACK_BUILD_CMD`, `RAILPACK_START_CMD`, `RAILPACK_NODE_VERSION` | yes            | no                  | no     | Left over from before `railway.ts` set the build and start. Compare them with `railway.ts`, then remove them.                                |
| `LOAD_TEST_KEY`                                                     | no             | never in normal use | yes    | Lifts rate limits for a load test. Set only for the test, at least 32 characters, then delete it.                                            |
| `AUTH_DEV_BYPASS`                                                   | no             | **never**           | no     | Turns off OTP checks. The API refuses to start with it in production.                                                                        |
| `REVIEW_LOGIN_PHONE`, `REVIEW_LOGIN_CODE`                           | no             | app review only     | yes    | Fixed OTP reviewer account. Never use a staff or Head Admin number.                                                                          |
| `HEAD_ADMIN_PHONES`                                                 | **no**         | for owner access    | yes    | Comma-separated E.164 mobile numbers auto-granted `head_admin` on boot & sign-in, and protected from demotion or disabling.                  |
| `MIN_APP_VERSION`                                                   | no             | no                  | no     | The oldest app version still served, such as `1.2.0`. Older apps get a 426 and are asked to update. Unset, or not a version: no app is blocked. |
| `ALLOW_REMOTE_DATA`                                                 | no             | never on Railway    | no     | Local development only. Lets a laptop reach one named remote database or bucket.                                                             |

## Website (`web`)

`VITE_*` values are compiled into the browser bundle when the site builds. They are public, so restrict them at their providers. Changing one needs a rebuild, not just a restart.

| Variable                                        | On Railway | Required    | Purpose                                                                                     |
| ----------------------------------------------- | ---------- | ----------- | ------------------------------------------------------------------------------------------- |
| `API_ORIGIN`                                    | yes        | yes         | The API over the private network: `http://buyandbuild.railway.internal:<port>`.             |
| `VITE_ADMIN_HOST`                               | **no**     | no          | Hostname of the admin console, e.g. `admin.buynbuild.in`. Unset: the console is at `/admin`. Set: it is at `/` on that host and `/admin` is a 404. Attach the domain first, or nobody can open admin. |
| `VITE_APP_TITLE`                                | yes        | no          | The site title.                                                                             |
| `VITE_MSG91_WIDGET_ID`, `VITE_MSG91_TOKEN_AUTH` | yes        | for sign-in | MSG91 OTP widget, client side. Restrict its domains in MSG91.                               |
| `VITE_GOOGLE_MAPS_API_KEY`                      | yes        | no          | Map picker and nearby places. Restrict it in Google Cloud to our domains and the APIs used. |
| `VITE_MATERIALS_ORDERING`                       | **no**     | no          | `true` shows the cart and checkout. Set it with the API's `MATERIALS_ORDERING`.             |

## GitHub Actions

| Name                                                                                                 | Kind      | Used by                                            |
| ---------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------- |
| `BACKUP_DATABASE_URL`                                                                                | secret    | `db-backup.yml`: Postgres through its public proxy |
| `BACKUP_R2_ACCOUNT_ID`, `BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY` | secrets   | `db-backup.yml`: the backup bucket                 |
| `SMOKE_API_URL`, `SMOKE_WEB_URL`                                                                     | variables | `smoke.yml`, after each deploy                     |

## Where the values live

Today the production values exist only in the Railway dashboard and in GitHub's secrets. Doppler holds the local development values for both apps (`pnpm env:pull`), not production's.

Rebuilding the project needs every secret above. Until Doppler holds them, keep a copy in the team's password manager, and update it when one changes. See [the rebuild runbook](runbooks/rebuild-railway.md).
