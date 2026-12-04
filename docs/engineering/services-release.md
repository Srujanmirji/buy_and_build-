# Services review and release

## Keep review separate from production

The Vercel project `buy-and-build-web`, in team
`buy-n-build-internet-private-limited`, deploys production from `main`.
The services work remains on `feat/services-marketplace` until client approval.

Do not publish that branch to the shared production domain using `vercel --prod`
for client review: the next main deployment replaces it with main's code.
Vercel deploys complete revisions; it does not combine features from two branches.

Use the [services review deployment](https://buy-and-build-w-git-5336ef-buy-n-build-internet-private-limited.vercel.app/services)
for review. Every services push
updates that branch deployment independently of main deployments. Keep deployment
protection enabled; reviewers must have authorized preview access.

Before a services release:

1. Fetch origin and merge current `origin/main` into the services branch. Keep
   main unchanged until client approval.
2. Run repository lint, web tests, web build, and migration/schema checks when
   backend changes are included.
3. Push to `feat/services-marketplace` and verify Vercel's deployment commit.
4. Check the stacked icon sections, category expansion/collapse, example cards,
   and both registration sign-in gates on the branch deployment.
5. After client approval, merge services into main through a reviewed PR. The
   normal main production pipeline then retains the services changes on future
   releases. Verify the production deployment contains the merged commit.

Do not change the production branch or roll production back to a services-only
revision without agreeing on how other main changes will reach production.

## Backend verification on 4 December 2026

The local API environment matches Doppler project `bnb-api`, config `dev`.
The `dev_personal` config currently uses the same database and R2 credentials;
`stg` and `prd` contain no application secrets. There are no Doppler integration
syncs configured in the accessible workspace. A Doppler update alone does not
prove Railway received it. Verify the deployed API's settings separately.

- Migration `0053_service_taxonomy_gaps` already matched the database ledger by
  hash and timestamp; all 11 categories and 11 definitions are active.
- Migration `0059_outgoing_lord_hawal` was pending. After the fresh-schema check
  passed, the repository migrator applied it. Its hash matches the ledger; both
  new tables and seven indexes exist. No journal migration remains pending in
  this configured database.
- A real temporary R2 object was uploaded, downloaded byte-for-byte, and deleted
  successfully using the current credentials. This verifies bucket access, not
  credential rotation or an authenticated upload through the deployed API.
- The deployed API health and service catalogue both returned HTTP 200, with all
  11 categories and all 11 definitions from migration 0053 present.
- R2 credential rotation remains pending Cloudflare administration and Railway
  deployment access. Keep the current key working until its replacement has been
  deployed and verified, then revoke the old token and verify it is rejected.

For rotation, create a bucket-scoped Object Read & Write token in Cloudflare,
store the replacement credentials in the active Doppler config without putting
values in commands, chat, logs, or tracked files, and update all actual consumers.
Confirm the Railway service has the replacement before revoking the old token.
Do not substitute short-lived credentials derived from the exposed parent token
for rotation of that parent token.
