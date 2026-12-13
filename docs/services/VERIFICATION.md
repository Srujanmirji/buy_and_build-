# Services verification — 31 October 2026

Latest expert expansion verification is appended below under1 November2026.

Branch: `feat/services-marketplace`. Baseline: `70582acf22ebfd930471487199c4caa756b36ac0`.
No commit, live migration, deployment or external transaction was performed.

## Evidence

- Explicit full API run: **458 passed**, zero failures/skips, including eight services integration tests. Every test file was enumerated with `rg`; PGlite databases were disposable.
- Root web run: **609 passed**. Five more form/regression cases were subsequently added; the final focused services suite verifies them alongside the existing service tests.
- Focused services UI: **16 passed** across four files. Covers real catalogue links, retry states, private requests, failed-submit preservation, package inputs/server-owned totals and preserving provider selection between compatible subservices.
- Mobile pure-function tests: **73 passed**; shared utility tests: **12 passed**. Existing database schema checks passed with the new migrations.
- Fresh-context review completed. Quote-revision acceptance races, SQL filtering before limits, transactional notifications, dispute resume/cancel, recurring visit overlap and provider selection issues were fixed and checked again.

## Commands

```powershell
# Repository root
pnpm typecheck --concurrency=1
pnpm lint --concurrency=1
pnpm build --concurrency=1

# apps/api, outside the sandbox OS-user restriction
$serviceRegressionFiles = @(rg --files src -g '*.test.ts')
node --no-wasm-code-gc --import tsx --test --test-concurrency=2 @serviceRegressionFiles

# Repository root; Node 26 built-in storage conflicts with jsdom otherwise
$env:NODE_OPTIONS='--no-experimental-webstorage'
pnpm --filter @buybuild/frontend test src/features/services --maxWorkers=1
```

Logs are in `G:/BNB/services-*.log`. `pnpm test` exited successfully with the
compatible storage flag, but its tsx glob reported **zero API tests** on this
Windows runtime. That is not API evidence; the explicit 458-test run above is.
Parallel compilation while the database suite and preview ran caused local
out-of-memory process exits. Checks were rerun serially after stopping previews.
React act warnings and the existing Turbo build-output warning remain.

## Browser checks

Used an isolated localhost Express/PGlite fixture with fake customer/provider/admin
accounts and the real service router and frontend. No production credentials or
external notifications were used. Verified:

- Existing shell/catalogue and provider-selected request form.
- A real fixture package, quantity two, ₹300 computed total, booking confirmation
  and persisted appointment in the customer's workspace.
- Customer request → provider inbox with exact address withheld → provider quote
  with scope/exclusions/materials/expiry → customer acceptance at ₹450 → saved job.
- Provider appointment scheduling with saved dates; provider view excludes the
  customer arrival code. Customer view shows the code and direct-payment copy.

A local preview tab crashed during the high-memory regression run. A fresh tab
after stopping the competing workload completed the quote/schedule checks.
Screenshot: `G:/BNB/services-workspace-proof.png` (test data).

## Limits

No live PostgreSQL migration/connectivity, OTP, push delivery, payment settlement,
Android runtime parity or new native services screens were verified. The migrations
are local artifacts pending the project's reviewed deployment process. Providers
must supply actual offers, prices, coverage and availability before customers can
book them. The catalogue does not import competitor businesses or private data.

## 1 November2026 — expert expansion

The same branch and baseline apply. OpenAPI regeneration completed; a normalized
whole-document comparison confirmed the final formatting/reordering preserved
every contract value. Existing definitions changed only for provider category
expansion, the additional provider sort and correction of a pre-existing OTP
response reference. No dependency was added.

- Full web suite: **621 tests passed across89 files**, zero failures, using
  `NODE_OPTIONS=--no-experimental-webstorage` and `--maxWorkers=1`.
- Focused API regression: **24 passed**, zero failures/skips. Explicit files:
  professionals integration, existing service jobs, trades, trades search and module
  boundaries. The six new professional cases cover privacy/ownership, expert SQL
  filters, real fees, capacity/idempotency, remote lifecycle and participant-only
  sessions, enquiry review, inactive owner settings and contract validation.
- Disposable migration/schema verification: **64 checks passed** through0040.
- `pnpm typecheck --concurrency=1`, `pnpm lint --concurrency=1` and
  `pnpm build --concurrency=1` passed. React act warnings and the existing Turbo
  frontend build-output warning remain. Full API/mobile/utility suites were not
  rerun for this extension; their earlier evidence above is historical.
- Fresh independent review findings were addressed and reviewed again. A browser
  check exposed React Router's default-route prop wrapper dropping admin mode;
  a named shared workspace view plus default route wrapper fixed it. The new
  admin-route regression test passes in the full web suite.

Backend command from apps/api (tsx required the sandbox OS-user restriction to be
lifted; databases remain disposable):

```powershell
node --no-wasm-code-gc --import tsx --test --test-concurrency=1 src/modules/trades/professionals/professionals.integration.test.ts src/modules/trades/work/services.integration.test.ts src/modules/trades/trades.test.ts src/modules/trades/trades-search.integration.test.ts src/modules/module-boundaries.test.ts
node test/schema.test.mjs
```

Browser verification used the actual frontend and services router with fake
accounts and an isolated PGlite fixture. Verified expert discovery and portfolio,
future remote appointment selection/server fee/confirmation, customer workspace,
provider acceptance and scheduling, private message and meeting link visibility,
public provider enquiry receipt, and admin enquiry status persistence. Remote
appointments omit address/arrival-code requirements. No external video room was
joined and no payment was taken. Screenshots are G:/BNB/experts-*-proof.png.

Logs: G:/BNB/experts-full-web.log, experts-api-final.log, experts-schema.log,
experts-contract-final.log, experts-typecheck-final.log, experts-lint-final.log and
experts-build-final.log. Serial DB execution avoids a reproduced local memory
limit with multiple PGlite processes. Contract generation temporarily invalidated
the development server's module cache; restart restores the preview.

Migration0040 and prior service migrations0036–0039 have not been applied live.
There is no commit or deployment. Preview fixture scripts and credentials remain
outside the repository. Android REA analysis and exact unseen competitor flows
remain unverified; the supplied video and public rendered pages are the evidence.
