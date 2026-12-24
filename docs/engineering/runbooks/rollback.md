# Roll back a bad deploy

Use this when a deploy is live and broken: errors up, the post-deploy smoke
workflow failed, or users report a fault that started with the deploy.

**A deploy that failed** opens the issue "Production deploy failed". The old
version of that service keeps serving, but the other service may have deployed.
Read the Railway log, then redeploy. A change that needs both goes out in two
releases, the API first, each compatible with the website already live.

## 1. Code: redeploy the last good version (minutes)

1. Railway → project `powerful-enthusiasm` → the service (`buy_and_build-` for
   the API, `web` for the site) → **Deployments**.
2. On the last deployment that was healthy, open the menu → **Redeploy**.
   Railway builds nothing new; it starts that image again and checks `/live`
   (the website: `/robots.txt`) before moving traffic. `/live` asks nothing of
   Postgres, but the API does not listen until Postgres has answered, so a
   release that cannot reach the database still takes no traffic.

   **An API release from before `/live` existed** answers it with 404. Use
   **Redeploy**, which starts the old deployment with its own settings, and so
   with its own health check. Do not use **Rollback** for such a release until
   it has been tried on staging: Railway's documentation does not say which health
   check it uses.

3. Confirm: run the **Post-deploy smoke** workflow by hand, and watch the
   error rate settle.
4. Then fix forward on `main` with a revert PR (`git revert <sha>`), so the next
   push does not deploy the bad code again.

### Changing the health check path

The new code goes live first, then the setting:

1. Merge the code that answers the new path, and check it on the live API:
   `curl --fail "$SMOKE_API_URL/live"` (the GitHub variable of that name holds
   the public address).
2. Only then run `railway config plan` and `railway config apply`.

The other way round, Railway checks a path that the running code does not have.
For `/live` this is done once, with the release that adds it.

## 2. Schema: usually leave it

Migrations are expand-contract ([../migrations.md](../migrations.md)), so the
previous code runs on the new schema. Do **not** hand-write a "down" migration
under pressure. Roll the code back and fix the schema forward.

Only if a migration destroyed data: restore with [restore.md](restore.md).

Before rolling back, read the `-- rollback-ok:` line of each migration that the
rollback passes over: it says what the old code does with the new rows.

**Rolling the API back past `0112` changes how blocks work.** `0112` gave
`blocks.user_blocks` a `place` column, and a block made from an anonymous post
is a separate kind. The older code does not read `place`, so it treats such a
block as an ordinary contact block and hides that person's leads too, which
tells the blocker who wrote the anonymous post. Prefer a fix forward. If you
must roll back, say so to the team, and roll forward again as soon as you can.

## Drill (do this once before launch, then every quarter)

On staging, with `/live` as the API's health check:

1. Break the start: set the API's `DATABASE_URL` to a host that does not exist
   and deploy. The pre-deploy step, which migrates, should stop it. To see the
   health check itself refuse one, deploy a commit that throws at the top of
   `apps/api/src/main.ts`. Breaking `/health` proves nothing: Railway does not
   ask it.
2. Put both right. Then deploy a commit that starts but returns 500 on a page,
   and roll it back with step 1 above.

Write down how long each took.

| Date | Who | Healthcheck blocked bad deploy? | Minutes to roll back |
| ---- | --- | ------------------------------- | -------------------- |
|      |     |                                 |                      |
