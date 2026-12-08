# Roll back a bad deploy

Use this when a deploy is live and broken: errors up, the post-deploy smoke
workflow failed, or users report a fault that started with the deploy.

## 1. Code: redeploy the last good version (minutes)

1. Railway → project `powerful-enthusiasm` → the service (`buy_and_build-` for
   the API, `web` for the site) → **Deployments**.
2. On the last deployment that was healthy, open the menu → **Redeploy**.
   Railway builds nothing new; it starts that image again and checks `/health`
   before moving traffic.
3. Confirm: run the **Post-deploy smoke** workflow by hand, and watch the
   error rate settle.
4. Then fix forward on `main` with a revert PR (`git revert <sha>`), so the next
   push does not deploy the bad code again.

## 2. Schema: usually leave it

Migrations are expand-contract ([../migrations.md](../migrations.md)), so the
previous code runs on the new schema. Do **not** hand-write a "down" migration
under pressure. Roll the code back and fix the schema forward.

Only if a migration destroyed data: restore with [restore.md](restore.md).

## Drill (do this once before launch, then every quarter)

On staging: deploy a commit that makes `/health` fail, watch the deploy refuse
to take traffic, then deploy one that passes `/health` but returns 500 on a page,
and roll it back with step 1. Write down how long each took.

| Date | Who | Healthcheck blocked bad deploy? | Minutes to roll back |
| ---- | --- | ------------------------------- | -------------------- |
|      |     |                                 |                      |
