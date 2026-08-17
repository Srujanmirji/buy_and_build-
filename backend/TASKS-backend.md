# TASKS — Backend

For Codex / Claude Code. Point the AI at one numbered task per session. "Do 3.2" — not "build auth".

Status: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

Read `AGENTS.md` and `ARCHITECTURE.md` first. Every task ends with `pnpm lint` passing.

---

**Legend:** `[x]` done · `[~]` partly done, with what is missing spelled out · `[ ]` not started.

## 1. Foundation

- [ ] 1.1 Init Turborepo + pnpm workspaces with `apps/api`, `apps/worker`, `packages/*`
- [ ] 1.2 Shared tsconfig, eslint and prettier in `packages/config`, strict mode on
- [x] 1.3 Express 5 app skeleton with health check, request ID, structured logging (pino)
- [x] 1.4 Error taxonomy: `AppError` subclasses + a single error-handling middleware
- [x] 1.5 Drizzle setup, connection pool, `pnpm db:migrate` wired
- [x] 1.6 Define Drizzle tables module by module
- [x] 1.7 First migration runs clean against an empty database
- [~] 1.8 Seed script: cities, localities, categories for the launch city — `load-pincodes.mjs` loads all 19,586 Indian pincodes; categories still to do
- [ ] 1.9 Redis client + BullMQ queue registration
- [ ] 1.10 `apps/worker` entrypoint sharing the same modules
- [ ] 1.11 Vitest setup with a test database and per-test transaction rollback

## 2. Contract layer

- [x] 2.1 `openapi.yaml` skeleton: info, servers, security schemes, error responses
- [ ] 2.2 Pagination, sorting and filter conventions defined once and reused
- [x] 2.3 `pnpm gen:contracts` generating Zod schemas + types into `packages/contracts`
- [~] 2.4 Request validation middleware driven by the generated schemas — every route validates with the generated Zod schema, but per-route rather than as middleware
- [ ] 2.5 `packages/sdk` typed client generated from the same spec

## 3. Identity

- [x] 3.1 `identity` module scaffold — routes, service, repository, mapper
- [ ] 3.2 OTP request endpoint with Redis rate limiting (per phone, per IP)
- [x] 3.3 OTP verify → create or fetch user → issue tokens
- [ ] 3.4 Access token (15min JWT) + rotating refresh token in httpOnly cookie
- [ ] 3.5 Refresh endpoint with rotation and reuse detection
- [ ] 3.6 Logout: revoke session, add to Redis denylist
- [~] 3.7 `requireAuth` middleware + `requireCapability(cap)` guard — `requireUser` and `requireAdmin` exist and are enforced on every protected route; no capability system yet
- [ ] 3.8 Capability grant/revoke service, called by KYC on approval
- [~] 3.9 Profile read and update endpoints — onboarding write done (`POST /v1/auth/onboarding`); `GET /v1/auth/me` is specified but not implemented

## 4. KYC

- [ ] 4.1 `kyc` module scaffold + application create (DRAFT)
- [ ] 4.2 Presigned upload URLs into the private KYC bucket
- [ ] 4.3 Submit application → SUBMITTED, enqueue verification job
- [ ] 4.4 KYC provider adapter behind an interface (stub implementation first)
- [ ] 4.5 Worker job: call provider, store token + masked last-4, never the raw number
- [ ] 4.6 Status transition service writing to `kyc.status_events` on every change
- [ ] 4.7 Admin review endpoints: approve, reject, request more info
- [ ] 4.8 On approval, grant capabilities by track (personal → post, business → sell)
- [ ] 4.9 Worker job: purge documents past `purge_after`

## 5. Billing and entitlements

- [ ] 5.1 `billing` module scaffold + plan and entitlement seed data
- [ ] 5.2 `resolveEntitlements(userId)` with Redis caching and explicit invalidation
- [ ] 5.3 Razorpay client wrapper + subscription creation endpoint
- [ ] 5.4 Webhook endpoint: signature verification, idempotent insert into `webhook_events`
- [ ] 5.5 Webhook handlers — activated, charged, halted, cancelled, expired
- [ ] 5.6 Apple IAP: App Store Server API receipt verification
- [ ] 5.7 Apple Server Notifications V2 handler mapped to the same grant path
- [ ] 5.8 Ledger service: write balanced double-entry rows in one transaction
- [ ] 5.9 On subscription change, refresh `contact_public` on the user's listings and provider row
- [ ] 5.10 Worker job: monthly partition creation for ledger and audit log
- [ ] 5.11 Worker job: nightly reconciliation of `contact_public` against live subscriptions

## 6. Estate

- [ ] 6.1 **`listings.service.ts` written by hand — this is the gold standard file**
- [~] 6.2 Listing CRUD with ownership checks in the service layer — create and list-own done, scoped by session; no update or delete yet
- [ ] 6.3 Slug generation and uniqueness per city
- [ ] 6.4 Media: presigned upload, cover selection, ordering, EXIF stripping on ingest
- [~] 6.5 Publish flow: DRAFT → PENDING_REVIEW → ACTIVE, with listing-slot quota check — submit lands in PENDING_REVIEW and moderation publishes; no quota check
- [ ] 6.6 Search endpoint — locality, price range, type, beds, sorting, keyset pagination
- [ ] 6.7 Geo search by radius using the GiST index
- [ ] 6.8 Listing detail with the correct contact state resolved (locked/unlocked/public)
- [ ] 6.9 Facet counts via a materialized view, refreshed by the worker

## 7. Directory

- [ ] 7.1 `directory` module scaffold + provider profile CRUD
- [ ] 7.2 Category assignment with a single enforced primary
- [ ] 7.3 Coverage area: radius or polygon, with serviceability check
- [ ] 7.4 Provider search — category, distance, rating, verified filter
- [ ] 7.5 Provider detail with contact state resolved

## 8. Leads and contact reveal

- [ ] 8.1 `leads` module scaffold
- [ ] 8.2 **Contact resolution service — owner-public checked before viewer quota**
- [ ] 8.3 `POST /leads/reveal` — entitlement check, ledger write, return number
- [ ] 8.4 Idempotency: re-revealing an already-revealed contact never burns quota
- [ ] 8.5 Quota exhausted response with reset date
- [ ] 8.6 Enquiry create + seller inbox endpoints
- [ ] 8.7 Reveal history endpoint for the buyer account page
- [ ] 8.8 Rate limiting and anomaly detection on reveal and search

## 8b. Referral programme

The ₹400-per-approved-listing scheme. Absent from this list until now, despite
being the client's headline feature — recording it so it stops being invisible.

- [x] 8b.1 Schema: agents, append-only ledger, withdrawals, settings
- [x] 8b.2 Balance as `sum(points)` over the ledger — no stored column that can drift
- [x] 8b.3 `GET /v1/referral/me` — balance, lifetime, threshold, gate, history
- [x] 8b.4 `POST /v1/referral/withdrawals` — amount read from the ledger, never the client
- [x] 8b.5 Award on listing approval, never on submission
- [x] 8b.6 Database guards: one award per listing, no self-referral, amount pinned to settings
- [x] 8b.7 Admin: settings, agent block/remove, withdrawal settle, refund on rejection
- [ ] 8b.8 Agent-facing listing submission UI wired to the API (still localStorage)
- [ ] 8b.9 Payout execution — the ledger records what is owed; nothing pays it out yet
- [ ] 8b.10 TDS on commission above the annual threshold (s.194H)

## 9. Ops

- [ ] 9.1 Audit log service, called from every admin mutation
- [x] 9.2 Moderation queue endpoints: listing approve, reject with reason
- [ ] 9.3 Abuse report intake and queue
- [ ] 9.4 Admin user and seller management endpoints
- [ ] 9.5 Notification service: SMS + push adapters behind one interface
- [ ] 9.6 Worker jobs for notification dispatch with retry and dead-letter

## 10. Hardening

- [ ] 10.1 **Serializer audit: no locked contact number appears in any response payload**
- [ ] 10.2 IDOR sweep — every `/:id` endpoint scoped by owner or capability
- [ ] 10.3 Query-count assertion in tests; fail any endpoint over threshold (N+1 guard)
- [ ] 10.4 `EXPLAIN ANALYZE` on the ten hottest queries; confirm index usage
- [ ] 10.5 PgBouncer deployed in transaction mode before a second API replica
- [ ] 10.6 Load test with k6 against staging, realistic query mix
- [ ] 10.7 Nightly `pg_dump` to object storage + a verified restore
- [ ] 10.8 Sentry, uptime alerting, Railway spend alerts at 50% and 80%

---

## v2 — Materials (out of v1 scope, see PRD)

Catalog, variants, seller offers, inventory reservations, cart, checkout, GST invoicing, serviceability, dispatch console, returns, COD reconciliation.
