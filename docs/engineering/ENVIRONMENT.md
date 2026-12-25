# Environment

Everything production needs that is not in the code. The resources are declared in [`.railway/railway.ts`](../../.railway/railway.ts). The variables are listed here because their values cannot go in the repository.

The "On Railway" column is from `railway config pull` on 9 Dec 2026, which lists each service's variables by name only.

## Resources

All four are in the Railway project `powerful-enthusiasm`, environment `production`, region `asia-southeast1-eqsg3a`.

| Resource         | What                                                                                                                                    | Size                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `buy_and_build-` | The API. 2 replicas, private host `buyandbuild.railway.internal`.                                                                       | default limits              |
| `web`            | The website, server-rendered. 1 replica.                                                                                                | 2 vCPU, 2 GB                |
| `Postgres`       | Railway's Postgres. Private host `postgres.railway.internal`, plus a public TCP proxy on 5432 for the 6-hourly backup and local tools.    | 2 vCPU, 2 GB, 5 GB volume   |
| `Redis`          | Railway's Redis, used as a cache only: no saving to disk, 256 MB max, oldest keys evicted first. Private host `redis.railway.internal`. | 1 vCPU, 2 GB, 500 MB volume |

Outside Railway:

| Resource       | Where         | Used for                                                                  |
| -------------- | ------------- | ------------------------------------------------------------------------- |
| Uploads bucket | Cloudflare R2 | Listing photos and documents, when `FILE_STORAGE=r2`                      |
| Backup bucket  | Cloudflare R2 | 6-hourly `pg_dump` files, kept 30 days (`.github/workflows/db-backup.yml`) |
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
| `IDENTITY_NUMBER_KEY`                                               | not checked    | to take PANs        | yes    | Seals PANs before they are stored: 32 bytes of base64. **A database cannot be read without the key it was written with.** Never replace it. |
| `PAYOUT_ACCOUNT_KEY`                                                | not checked    | to pay agents       | yes    | Seals agents' bank account numbers, the same way. A key of its own. Never replace it.                                                         |
| `MSG91_AUTH_KEY`                                                    | yes            | for sign-in         | yes    | MSG91 server key. Without it, sign-in answers "unavailable".                                                                                 |
| `MSG91_OTP_TEMPLATE_ID`                                             | **no**         | for app sign-in     | no     | DLT-approved OTP template. Until it is set, the mobile app cannot sign in. The website's widget does not need it.                            |
| `OTP_TEXTS_PER_HOUR`, `OTP_TEXTS_PER_DAY`                           | no             | no                  | no     | The most sign-in texts to all numbers together. Default 200 and 1000. The API logs an error at half. Raise them as sign-ups grow, and keep them well above the 30 and 100 that one network address may cause. |
| `CASHFREE_CLIENT_ID`                                                | **no**         | for online payment  | no     | Cashfree App ID. Without both Cashfree keys, checkout falls back to cash on delivery.                                                        |
| `CASHFREE_CLIENT_SECRET`                                            | **no**         | for online payment  | yes    | Cashfree Secret Key. Authenticates the API and checks webhook signatures.                                                                    |
| `CASHFREE_ENV`                                                      | **no**         | for online payment  | no     | `production` for live money; unset or `sandbox` for testing. Anything else switches Cashfree off, and sandbox is refused on the live server. |
| `WEB_ORIGIN`                                                        | **no**         | no                  | no     | The website's https address. Cashfree sends a buyer back to their orders there if the payment leaves our page.                               |
| `MATERIALS_ORDERING`                                                | **no**         | to sell materials   | no     | `true` lets everyone place and pay for orders. Otherwise only admins can, for testing before launch.                                         |
| `WEB_CONCURRENCY`                                                   | yes            | no                  | no     | API processes per replica. The database pool is shared out between them.                                                                     |
| `DB_POOL_MAX`                                                       | no             | no                  | no     | Overrides the pool size per process. Default: 20, shared across `WEB_CONCURRENCY`.                                                           |
| `LOG_LEVEL`                                                         | no             | no                  | no     | pino level. Default `info`; keep it there in production (runbooks/restore.md).                                                               |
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

### `API_ORIGIN` and the rate limits

The API counts requests per visitor by the `X-Real-IP` header ([`client-ip.ts`](../../apps/api/src/platform/http/client-ip.ts)). Without that header it uses the connection's own address. Railway's edge sets the header on the way into the website, and the website passes it on. It survives only when the website calls the API over the private network. Over the API's public address Railway's edge replaces it with the website's address, so **every website visitor shares one allowance** for sign-in, browsing and support.

Set on the `web` service in Railway:

```
API_ORIGIN=http://buyandbuild.railway.internal:<port>
```

- `http`, not `https`: the private network has no TLS.
- `<port>` is the port the API listens on: the `port` field of the `API listening` line in the API's deploy log. Railway supplies `PORT`. If you add it as a variable on `buy_and_build-`, use that same number: a different one can cut off the public address, which the app uses.
- A change to `API_ORIGIN` needs a redeploy of `web`.

The website logs one error as it starts when `API_ORIGIN` is missing or is not a `.railway.internal` (or localhost) address: search the `web` log for `API_ORIGIN`. It still starts.

To check the live result, request `https://www.buynbuild.in/v1/services/catalogue` from two different networks (for example Wi-Fi and mobile data) and compare the `pk` value in the `RateLimit-Policy` response header. The two must differ. If they match although `API_ORIGIN` is private, something else between the visitor and the API is replacing `X-Real-IP`.

## GitHub Actions

| Name                                                                                                 | Kind      | Used by                                            |
| ---------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------- |
| `BACKUP_DATABASE_URL`                                                                                | secret    | `db-backup.yml`: Postgres through its public proxy |
| `BACKUP_R2_ACCOUNT_ID`, `BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY` | secrets   | `db-backup.yml`, `backup-freshness.yml`, `restore-drill.yml` |
| `BACKUP_R2_READ_ACCESS_KEY_ID`, `BACKUP_R2_READ_SECRET_ACCESS_KEY` (optional)                        | secrets   | A read-only key for the freshness check and drill  |
| `BACKUP_PUBLIC_KEY` (optional)                                                                       | variable  | `db-backup.yml`: encrypts each dump |
| `BACKUP_PRIVATE_KEY` (with the public key)                                                           | secret    | `restore-drill.yml`: decrypts the newest dump |
| `BACKUP_EXPIRY_BY_R2` (optional)                                                                     | variable  | `true` once an R2 lifecycle rule deletes old backups |
| `SMOKE_API_URL`, `SMOKE_WEB_URL`                                                                     | variables | `smoke.yml`, after each deploy                     |

## Where the values live

Today the production values exist only in the Railway dashboard and in GitHub's secrets. Doppler holds the local development values for both apps (`pnpm env:pull`), not production's.

Rebuilding the project needs every secret above. Until Doppler holds them, keep a copy in the team's password manager, and update it when one changes. See [the rebuild runbook](runbooks/rebuild-railway.md).
