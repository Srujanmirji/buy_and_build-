# Buy & Build — Load Testing

How to find out how many requests per second the API handles, and what gives out first.
Run it on a **staging copy**, never on production: production has real users, and no
listings yet, so a test there would be both risky and too optimistic.

Tools: [k6](https://k6.io) on your own machine (`brew install k6`; not a project
dependency), the Railway CLI, and `psql`.

## Results so far

| Date | Setup | Result | What gave out |
| --- | --- | --- | --- |
| 2026-11-09 | Production; setup and mix not recorded | ~600 requests/s (from the commit messages) | Never found: the test machine, the CPU or the pool. This is why the API now logs `runtime stats` and `Server-Timing` |
| 2026-11-20 | Staging, 20,000 listings, 2 replicas × 4 processes | Stopped at **~190 requests/s** (p95 626 ms, p99 1.8 s, 0 failed) | The **database pool**: 16–55 queries per process waiting for one of 5 connections. Event-loop delay stayed at its 11–13 ms baseline, so not CPU |
| 2026-11-22 | Same, after PR #118 (indexed place filter) | Stopped at **~580 requests/s** (98,274 requests, 84 failed = 0.08%, p95 531 ms) | Not the API: time inside it was p95 12 ms, no query waited for a connection, queries averaged ~3 ms. The limit moved to the load source (one laptop, ~800 connections) or the network |
| 2026-11-22 | Same, redeploy while 100 requests/s ran for 5 minutes | **30,001 of 30,001** answered 200; no 5xx, no dropped connections | — |

The first run's culprit was the listing search's place filter, `city ilike … or exists
(… geo.pincodes …)`. No index could serve it, so one count took 55 ms and a search holds
two connections (a count and a page) at once. It now takes about 6 ms.

580 requests/s is a **floor**. To find the real ceiling, run k6 from inside Railway's
network (a one-off service in the staging environment) instead of from a laptop.

### What the cache does to a test

Public reads that are the same for every viewer are cached in Redis, keyed by URL: for
60 seconds for listing search, listing detail and similar listings, the materials
catalogue, project search, project and builder pages, and the provider directory's search
and detail; for 10 minutes for the rarely changing ones (geo, places, categories). Every
response says which it was in its `x-cache` header (`HIT` or `MISS`).

The k6 mix picks a random city, purpose, type, bedroom count, sort and page on purpose, so
most search requests are misses and reach Postgres. The numbers above are therefore close
to the **database worst case**. Real traffic repeats popular searches and will do better.
To measure the cached path instead, point k6 at a short fixed list of URLs. The two
numbers answer different questions: "what does the database survive?" and "what does a
busy day cost?".

Never put the cache on a route that reads the session: it stores a response by URL and
replays it to whoever asks next. Each router's tests pin this (a signed-in route must
answer two users from their own data).

## 1. Make a staging environment

Duplicating production gives the API, Postgres and Redis services, but **Postgres comes
up empty**. Turn off everything that reaches real people or real data as you create it:

```bash
railway environment new staging --duplicate production \
  --service-config buy_and_build- variables.MSG91_AUTH_KEY.value "" \
  --service-config buy_and_build- variables.FILE_STORAGE.value "disk" \
  --service-config buy_and_build- variables.R2_ACCESS_KEY_ID.value "" \
  --service-config buy_and_build- variables.R2_SECRET_ACCESS_KEY.value "" \
  --service-config buy_and_build- variables.R2_ACCOUNT_ID.value "" \
  --service-config buy_and_build- variables.R2_BUCKET.value ""
```

That disables SMS (sign-in is unavailable on staging) and file uploads to the real R2
bucket. The staging API reaches its own Postgres and Redis over the private network.

Railway's CLI is linked to **one environment at a time**. After this, `railway …` acts
on staging until you run `railway environment production`. Pass `--environment staging`
explicitly on every command below, so nothing depends on what is linked.

## 2. Load the data

Every command below checks first that it is **not** pointed at production. Keep that
habit: `railway run` hands you a real connection string.

```bash
cd apps/api
# Schema. Run it with a host check; production's public proxy host is the one to refuse.
railway run --service Postgres --environment staging -- sh -c '
  T=$(node -e "console.log(new URL(process.env.DATABASE_PUBLIC_URL).host)")
  case "$T" in <production-host>*|"") echo "REFUSING: $T"; exit 1;; esac
  DATABASE_URL="$DATABASE_PUBLIC_URL" ALLOW_REMOTE_DATA="${T%%:*}" pnpm db:migrate'
```

Then, the same way (`DATABASE_URL="$DATABASE_PUBLIC_URL"` inside the `sh -c`):

1. **Pincodes:** `node scripts/load-pincodes.mjs` (needs `scripts/india_post_offices.csv`,
   which is gitignored).
2. **Materials catalogue:** copy `catalogue.categories`, `brands` and `skus` from
   production with `psql \copy … to` (read-only: set
   `PGOPTIONS="-c default_transaction_read_only=on"`), then into staging through temp
   tables with `insert … select … on conflict do nothing`, because the migrations already
   seed some categories. This uses `\copy` because `pg_dump` refuses a server newer than
   itself (a local 16 against Railway's Postgres 18).
3. **Listings:** `node scripts/seed-load-test.mjs` adds 20,000 published listings in
   about 6 seconds (`--listings=N`, `--remove` to take them out). It refuses to run if
   the database has any user it did not create, so it cannot write to production.

The import scripts `import-research-catalogue.mjs` and `import-materialdepot.mjs` read
`DATABASE_URL` from `apps/api/.env`, which points at production. Do not use them for
staging.

Staging's fresh database also lacks `pg_stat_statements`:
`create extension if not exists pg_stat_statements`.

## 3. Let the test past the rate limit

The API limits each IP to 1,500 reads a minute. A request that carries the right
`x-load-test-key` skips it. Set the key on **staging only** (32+ characters), and unset it
when you are done:

```bash
railway variables --service buy_and_build- --environment staging \
  --set "LOAD_TEST_KEY=$(openssl rand -hex 32)"
```

Keep your own copy of the key to pass to k6; do not paste it into chat or commit it.

## 4. Run it

```bash
ulimit -n 20000
k6 run -e MODE=smoke -e KEY="$LOAD_TEST_KEY" apps/api/scripts/load-test.k6.js
k6 run -e MODE=ramp  -e KEY="$LOAD_TEST_KEY" apps/api/scripts/load-test.k6.js
k6 run -e MODE=soak -e RATE=300 -e KEY="$LOAD_TEST_KEY" apps/api/scripts/load-test.k6.js
```

- **smoke** first: if anything but 200 comes back, fix that before loading it.
- **ramp** stops itself at p95 > 500 ms or > 1% failures. The rate when it stops is the
  capacity at that standard.
- **soak** at about 70% of that rate, for memory growth or a slowly filling pool.
- **Deploy test:** `MODE=soak RATE=100 DURATION=5m`, then `railway redeploy --service
  buy_and_build- --environment staging --yes` after a minute. The report ends with a
  count per status; anything other than 200 is a request the deploy lost.

Reset the query statistics just before a run, so the report shows only that run:
`select pg_stat_statements_reset();` (staging only).

## 5. Read the results

| Signal | Where | If it is high |
| --- | --- | --- |
| Requests/s, p50/p95/p99, failures | k6 report | The headline number |
| `app_time_ms` vs `http_req_duration` | k6 report | A big gap means the time is outside the API: network, Railway's edge, or the laptop |
| `eventLoopP99Ms` | `runtime stats` lines in the API logs, every 15 s per process | Above ~15 ms means CPU-bound: more processes or replicas help. ~11–13 ms is the idle baseline |
| `poolWaitingPeak` | same lines | Above 0 means queries wait for a connection: make the queries cheaper first, then raise `DB_POOL_MAX` (Postgres allows 500; the API uses 20 per replica) |
| Slowest queries | `pg_stat_statements` ordered by `total_exec_time` | Anything over ~10 ms on average, or run thousands of times, wants an index, paging or caching |
| Postgres and Redis CPU, memory, evictions | Railway Metrics for those services | Postgres CPU near its limit after the query fixes is the case for a read replica |

`railway logs --service buy_and_build- --environment staging` returns only the latest
deployment's recent lines, so read the runtime stats right after the run. If none of the
API, Postgres and Redis is busy while latency rises, the load source is the limit.

## 6. Clean up

Staging bills while it runs. Delete the environment in the Railway dashboard (Settings →
Environments) when you are done, or at least unset `LOAD_TEST_KEY` and run
`node scripts/seed-load-test.mjs --remove`.

## Migrations: a hazard found along the way

Production's database had two migrations applied that `main` did not contain
(`0054_sheet1_service_categories` and `0055_provider_also_categories`). Someone ran
`db:migrate` against production from a feature branch, and the branch never reached
`main`: PR #103 was stacked on #102's branch and merged **after** #102 had already merged
into `main`, so GitHub showed it as merged while its commit sat on a finished branch.
They were landed afterwards as `0055_sheet1_service_categories` and
`0056_provider_also_categories`.

What to remember about how Drizzle decides what to run:

- It reads the **latest applied** migration once, then runs every migration in the journal
  with a **newer timestamp**. A brand-new database has no latest, so it runs everything.
  An *existing* database that already ran something newer silently skips an older one.
- So a migration that production already has but `main` gains later needs a **fresh
  timestamp** (so every database runs it) and SQL that is **safe to run twice** (so
  production, which already has it, is left unchanged). `test/schema.test.mjs` runs those
  two again and fails if anything changes.
- Run production migrations only from `main`.
- Turn on GitHub's "automatically delete head branches": a stacked PR is then retargeted
  to `main` when its parent merges, instead of merging into a branch nobody ships.
