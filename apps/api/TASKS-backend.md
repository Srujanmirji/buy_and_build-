# TASKS — Backend

For Codex / Claude Code. Point the AI at one numbered task per session. "Do 3.2" — not "build auth".

Status: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

Read `AGENTS.md` and `ARCHITECTURE.md` first. Every task ends with `pnpm lint` passing.

---

**Legend:** `[x]` done · `[~]` partly done, with what is missing spelled out · `[ ]` not started.

_Sections 1–10 re-checked against the code on 2026-11-19. Much of it was built
in a different shape from the original plan — no separate `kyc`, `billing`,
`directory` or `leads` modules, no worker, server-side sessions instead of
JWTs. Where that happened the line says what exists instead, so the box
reflects the need being met, not the plan being followed._

## 1. Foundation

- [~] 1.1 Turborepo + pnpm workspaces — `apps/api`, `apps/web`, `apps/mobile`, `packages/{config,contracts,ui,utils}` (2026-10-20). No `apps/worker`.
- [x] 1.2 Shared tsconfig and eslint in `packages/config`, strict mode on
- [x] 1.3 Express 5 app skeleton with health check, request ID, structured logging (pino)
- [x] 1.4 Error taxonomy: `AppError` subclasses + a single error-handling middleware
- [x] 1.5 Drizzle setup, connection pool, `pnpm db:migrate` wired
- [x] 1.6 Define Drizzle tables module by module
- [x] 1.7 First migration runs clean against an empty database
- [x] 1.8 Seed data — all 19,586 Indian pincodes via `scripts/load-pincodes.mjs`; product categories are admin-managed (`POST /categories`) rather than seeded
- [~] 1.9 Redis client — used as a bounded LRU cache for public reads (`platform/cache`). No BullMQ queues.
- [ ] 1.10 `apps/worker` entrypoint sharing the same modules
- [~] 1.11 Vitest with unit and `*.integration.test.ts` suites against a real Postgres, split across three CI runners; per-test transaction rollback not confirmed

## 2. Contract layer

- [x] 2.1 `packages/contracts/openapi.yaml` skeleton: info, servers, security schemes, error responses
- [~] 2.2 Pagination — offset paging on listing, provider and SKU search; not one shared convention, and not keyset
- [x] 2.3 `pnpm gen:contracts` generating Zod schemas + types into `packages/contracts`
- [~] 2.4 Request validation middleware driven by the generated schemas — every route validates with the generated Zod schema, but per-route rather than as middleware
- [ ] 2.5 `packages/sdk` typed client generated from the same spec

## 3. Identity

- [x] 3.1 `identity` module scaffold — routes, service, repository, mapper
- [x] 3.2 OTP request — phone OTP through MSG91 (`/otp/send`, `/msg91/verify`); a per-IP rate limit covers every route, and each phone is limited per window and per day (`OTP_MAX_REQUESTS`, `OTP_MAX_REQUESTS_PER_DAY`, `otp-guard.integration.test.ts`), with a lock-out after wrong codes
- [x] 3.3 OTP verify → create or fetch user → issue session
- [ ] 3.4 Access token (15min JWT) + rotating refresh token — _not built; sign-in uses a server-side session cookie. Decide whether this is still wanted._
- [ ] 3.5 Refresh endpoint with rotation and reuse detection — _same as 3.4_
- [x] 3.6 Logout revokes the session (`POST /logout`); no denylist needed with server-side sessions
- [~] 3.7 `requireUser`, `requireAdmin` and a seller guard are enforced on protected routes; no general capability system
- [ ] 3.8 Capability grant/revoke service — approvals create a seller or agent row instead (see 4.8)
- [x] 3.9 Profile read and update — `GET`/`PATCH /v1/auth/me`, onboarding write

## 4. KYC

Built as two application flows — seller applications (`seller` module) and
agent applications (`referral` module) — rather than a `kyc` module.

- [x] 4.1 Applications created as drafts (`PUT /draft`, `POST /applications`)
- [~] 4.2 Document uploads go through the API into private storage (R2 when configured), not presigned URLs
- [~] 4.3 Submit moves an application to review; no verification job
- [ ] 4.4 KYC provider adapter — DigiLocker groundwork only, not connected
- [~] 4.5 Agent Aadhaar stored as its last four digits only; no provider token, no worker job
- [ ] 4.6 Status transition history table
- [x] 4.7 Admin review: approve, reject, request more information — for both flows
- [x] 4.8 Approval grants by track — a seller row (may register pincodes and post offers) or a paid `referral.agents` row with a code
- [ ] 4.9 Purge documents past a retention date

## 5. Billing and entitlements

Razorpay is built against test keys for **orders**; subscriptions are not
started. Gated on the client's Razorpay KYC.

- [~] 5.1 `premium` module: admin sets the price, the free-month switch, and whether charging is on. `billing.subscriptions` holds each member's Cashfree subscription; a viewer plan and an owner plan (`plan` column), each with its own price and switch.
- [ ] 5.2 `resolveEntitlements(userId)` — reveal allowance is a fixed free 5 a month
- [x] 5.3 Cashfree client for order payments, and `cashfree-subscriptions.ts` for membership
- [x] 5.4 Payment confirmation is idempotent against a retried callback or a webhook arriving beside it (`orders.repository.ts`)
- [~] 5.5 Subscription events arrive on the payment webhook and name the subscription; `BillingService.applyGatewayState` asks Cashfree and records it. Built dark, to be run against the sandbox (docs/payments/CASHFREE.md, Subscriptions)
- [~] 5.5a Google Play Billing for Premium on Android: `payments/google-play.ts`, `POST /membership/play/verify`, Pub/Sub push at `/payments/google-play/webhook`, same `billing.subscriptions` (`gateway = 'play'`). Built dark; no Play Console account yet, no mobile purchase flow (docs/payments/GOOGLE_PLAY.md)
- [~] 5.6 Apple IAP: App Store Server API verification (`payments/apple-iap.ts`, `POST /membership/apple/verify`). Built dark; no Apple Developer account yet, no mobile purchase flow (docs/payments/APPLE_IAP.md)
- [~] 5.7 Apple Server Notifications V2 handler at `/payments/apple/webhook`, same grant path. Built dark, not run against Apple
- [~] 5.8 Append-only ledgers for referral and seller payouts (`BEFORE UPDATE OR DELETE` triggers, balance as a sum); not double-entry
- [~] 5.9 Owner plan makes reveals of that owner's number free (`contact_reveals.is_free`), read at reveal time; no `contact_public` column (DECISIONS 2026-12-19)
- [ ] 5.10 Worker job: monthly partition creation for ledger and audit log
- [-] 5.11 `contact_public` reconciliation: not needed while the owner plan is read at reveal time; the billing reconciler already keeps subscriptions current

## 6. Estate

- [x] 6.1 `listings.service.ts` — the reference file named in `AGENTS.md`
- [x] 6.2 Listing CRUD with ownership checks — create, update, pause, availability, permanent delete
- [~] 6.3 Listings use a public listing code rather than a slug; builders have slugs
- [x] 6.4 Media — photo upload, ordering, cover, metadata stripping on ingest, WebP sizes; video uploaded in pieces and streamed. Uploads go through the API, not presigned.
- [~] 6.5 Listings go live on posting and are reviewed afterwards (admin moderate); no listing-slot quota
- [~] 6.6 Search — locality (up to three), price, type, beds, 1 RK, parking, area, with-photos, sorting, offset paging; not keyset
- [ ] 6.7 Geo search by radius — no `ST_DWithin` and no GiST index in the migrations. Listings carry a pin for display only.
- [x] 6.8 Listing detail resolves contact state; the number is absent until revealed, and an owner cannot reveal their own
- [ ] 6.9 Facet counts via a materialized view

## 7. Directory

Built as the `trades` module (providers and experts).

- [x] 7.1 Provider profile, settings and portfolio endpoints; four-step onboarding for providers and experts on the existing account sign-in (2026-11-07)
- [~] 7.2 Categories are one shared taxonomy (`packages/contracts/service-taxonomy.ts`, migration 0053 adds earthing, demolition and machinery; legacy labels aliased). A single enforced primary is not confirmed.
- [~] 7.3 Coverage by city area (`GET /v1/geo/areas`), nearest first; no radius or polygon
- [~] 7.4 Provider search — service type (matched on structured offerings), area, rating (`minRating`), rate range for experts, construction groups first, 30-day interest count on results; no distance filter
- [x] 7.5 Provider detail with contact state resolved — subscribed providers are public; a locked card never carries a phone

## 8. Leads and contact reveal

Built as the `reveals` module plus enquiries in `estate` and `trades`.

- [x] 8.1 `reveals` module
- [~] 8.2 Contact resolution — owner-public checked for subscribed providers; listings have no owner subscription yet
- [~] 8.3 Reveal endpoint with the monthly allowance, counted per account; no ledger write
- [x] 8.4 Re-revealing an already-revealed contact costs nothing
- [x] 8.5 Allowance exhausted response, with the reset date
- [x] 8.6 Enquiries and the owner's leads inbox — statuses, notes, date range, CSV. For services, "I'm interested" (`POST /v1/providers/{code}/interest`, `trades.provider_interests`, migration 0052) replaces enquiries: the business sees counts, services and areas, never who
- [ ] 8.9 BnB Assured purchase for service businesses — the plan is shown at the premium price; no payment path (see 5.3)
- [~] 8.7 The owner sees who revealed their number (`/received`); a buyer's own reveal history surfaces through My activity — not verified against an endpoint
- [~] 8.8 Per-IP rate limiting, reads and writes counted apart; no anomaly detection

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
- [~] 8b.8 Agent portal posts and reads real listings. The demo code and the pretend authorisation-letter upload are gone (#267); the letter is added after publishing, because the agent form is not yet on server drafts
- [ ] 8b.9 Payout execution — the ledger records what is owed; nothing pays it out yet
- [ ] 8b.10 TDS on commission above the annual threshold (s.194H)

## 9. Ops

- [~] 9.1 Append-only audit log, written from admin and agent-application mutations; not confirmed for every admin mutation
- [x] 9.2 Moderation queue endpoints: listing approve, reject with reason
- [~] 9.3 Abuse reports for property listings, with an admin queue and resolve; nothing for users, sellers, materials or providers
- [x] 9.4 Admin user (disable) and seller (commission) management
- [~] 9.5 `notifications` module for order, lead, review and saved-search messages; no push adapter, live SMS blocked on DLT
- [ ] 9.6 Worker jobs for notification dispatch with retry and dead-letter

## 10. Hardening

- [x] 10.1 **Serializer audit: no locked contact number appears in any response payload** — every GET route is called anonymously and as a stranger (`src/modules/reveals/contact-serializer-audit.integration.test.ts`); no GET leak found. A new GET route fails the test until listed. Review also found, and fixed, that a lister a buyer had blocked could still get the number by answering their requirement
- [x] 10.2 IDOR sweep — every `/:id` endpoint scoped by owner or capability (`src/modules/idor-sweep.integration.test.ts`): every route with a path parameter, every method, is called by a non-owner of the same role and must be refused with nothing changed; public-by-design routes are listed with a reason. A new such route fails the test until listed. Ids sent in a request body are outside this sweep
- [ ] 10.3 Query-count assertion in tests; fail any endpoint over threshold (N+1 guard)
- [ ] 10.4 `EXPLAIN ANALYZE` on the ten hottest queries; confirm index usage
- [ ] 10.5 PgBouncer deployed in transaction mode before a second API replica
- [~] 10.6 Load test run against the API (keyed past the per-IP limit, with server timing reported); not k6 against staging
- [~] 10.7 Nightly `pg_dump` to R2, kept 30 days (`.github/workflows/db-backup.yml`); a restore has not been verified
- [ ] 10.8 Sentry, uptime alerting, Railway spend alerts — Vercel Speed Insights only

---

## 11. Materials as a marketplace

What exists today is a single shop: twelve `catalogue.skus` rows, one price list,
identical for every buyer in India. The client wants sellers who each serve the
pincodes they register, set their own price and delivery charge, and pay a
commission that differs per seller.

Three decisions, made 2026-08-27:

1. **One product list.** The platform owns the product; sellers attach an offer
   to it. Not a row per seller per product — with several sellers in one pincode
   the same cement bag would exist several times over with several spellings,
   and nothing could be compared.
2. **One seller per cart**, for now. Delivery is priced per seller, and a single
   order carrying two delivery charges is a lie the invoice cannot tell.
   Splitting a basket into an order per seller is a later project.
3. **The seller is paid directly; the platform takes only its commission.**
   Razorpay Route. See 11.10 for what that is gated on.

- [x] 11.1 `identity.sellers` — created inside the same transaction that
      records the approval, because an approved application with no seller
      behind it is an account that has been told it may sell and cannot. The
      insert is `on conflict do nothing` against one seller per account, so an
      application approved, sent back for more information and approved again
      finds the existing seller rather than granting a second one — and does
      not reset a commission an admin has already set.
      `commission_bp` is **null until an admin sets it**, deliberately not
      defaulted: a rate invented in a schema file is a number that quietly
      bills real people. A seller with no rate may exist and register pincodes;
      11.6 is where selling without one is refused.
- [x] 11.2 `identity.seller_pincodes` — many per seller, many sellers per
      pincode, indexed on pincode because every materials browse starts there.
      The format check refuses `012345` and `000000`: a malformed pincode does
      not error, it silently hides a seller from everybody.
      _Migration `0014_sellers.sql`, additive. **Not yet applied to Railway** —
      applying it to the live database is the client's call, not mine._
- [x] 11.3 Split the catalogue. `catalogue.skus` keeps what a product *is* and
      has lost `price_paise`, `mrp_paise`, `in_stock` and `min_order_qty` to
      `catalogue.offers`. GST stayed on the product: 28% on cement and 18% on
      steel is a property of the goods, so a seller cannot undercut a rival by
      declaring a lower tax rate.
      Two unique indexes, not one: Postgres treats nulls as distinct, so the
      ordinary "one offer per seller per product" rule does not cover the
      platform's own stock, and without the partial index a second null-seller
      row would sit there quietly and the browse would return the same bag of
      cement twice at two prices.
      Both catalogue queries now join the offer and share one column list, so a
      shelf that reads one set of columns and an invoice that reads another
      cannot drift apart — which is the bug the whole split exists to prevent.
      **`place()` refuses an ambiguous offer** rather than resolving it. With
      two sellers stocking one product, a request naming only the product
      cannot say which price was agreed to; building the map without the check
      keeps whichever row came back last, and bills one seller's price for
      another's goods, silently and consistently. The request has to carry the
      offer instead — 11.6.
- [x] 11.4 The twelve existing SKUs keep their prices, as offers with a **null
      seller**: they predate any seller existing, so they are the platform's
      own stock. A null offer takes no commission and owes nobody a payout.
      Naming a real seller for them later is an UPDATE, not another migration.
      _Verified against the live database: both migrations run inside a
      transaction, all twelve prices, MRPs, stock flags and minimums moved
      byte-identical, no price columns left on `skus` — then rolled back. The
      database was not changed._
- [x] 11.5 `GET /v1/catalogue/skus?pincode=` returns only what can reach that
      buyer: the platform's own stock, which goes everywhere, plus offers from
      **active** sellers who registered the pincode. A suspended seller comes
      off every shelf at once, which is the only thing suspension is for.
      With no pincode, only the platform's stock — with no location there is no
      honest way to say which sellers can reach you, and showing them all
      advertises cement that cannot be delivered. A malformed pincode is a 400
      rather than a silent fallback: falling back would show a Dharwad buyer
      none of the sellers who can actually reach them, with nothing on the page
      saying why.
      A left join to `sellers`, not an inner one — platform stock has no seller
      row, and an inner join would silently hide every one of those offers.
      The contract now carries `offerId`, `sellerId` and `sellerName`, so a
      buyer can see who is selling and 11.6 has something to name.
      _Tested against the real migrations on an in-memory Postgres: a Dharwad
      buyer never sees the Bangalore seller, a suspended seller undercutting
      everybody at ₹300 never appears, and a pincode nobody serves is a short
      shelf rather than an error._
- [x] 11.6 Order pricing reads the offer, not the SKU. `PlaceOrderLine` now
      carries `offerId`: a product no longer has one price, and a server that
      picked between two sellers would bill one seller's price for another's
      goods. The `AMBIGUOUS_OFFER` guard from 11.3 is gone because the
      ambiguity is gone.
      `order_items` gained `offer_id`, `seller_id`, `commission_bp` and
      `commission_paise`, snapshotted at the moment of sale exactly as
      `gst_rate_bp` already was. A seller told he earned one figure last month
      and a different one today has no reason to believe either.
      **Commission is taken on the goods only** — not on the GST, which is the
      government's, and not on delivery, which is the seller's own cost.
      **A seller with no rate cannot be bought from** (`SELLER_NOT_READY`).
      Approval creates the seller and an admin sets the rate afterwards;
      between the two there is no answer to what the platform kept, and
      inventing one is how a seller learns months later that he was charged a
      number nobody agreed to.
      **One seller per order, enforced server-side** (`MIXED_SELLERS`) — the
      app keeps one seller per cart, and this is the same rule where it cannot
      be edited out. The platform counts as a seller for this: its own stock
      cannot be mixed with somebody else's either.
      `orders.seller_id` as well as the per-line one, because every payout
      question starts with "which orders were mine" and answering it by joining
      through the lines and hoping they agree is how a seller gets paid for
      somebody else's cement.
      _Migration `0016` adds `offer_id` nullable, backfills every existing line
      to the platform offer for its SKU, then makes it NOT NULL — drizzle-kit
      writes `ADD COLUMN … NOT NULL`, which cannot succeed on a table that
      already has rows._
      _Both frontends moved with it: the app's cart is keyed by offer, and the
      website's checkout sends `offerId`. 165 backend, 27 app and 300 website
      tests pass._
- [~] 11.7 **Superseded 2026-09-06 — the platform delivers now.** The client
      will run delivery with his own agents, so the charge is the platform's and
      `geo.delivery_rates` (per pincode, still empty) becomes the right home for
      it again. The seller columns and the quoting logic are left in place until
      he explains the new pricing — quantity has to matter, since five bags and
      five hundred cannot cost the same, and it is now a platform cost line
      rather than a seller's. Do not tear this out on a half-understood model.
      _What was built:_ delivery comes from the **seller**, not from the offer — 11.3 put
      the terms in the wrong place. An order carries one seller and must
      therefore have one delivery charge; terms per product would let a basket
      of two of his own products disagree with itself, and something would have
      to pick. Moved to `identity.sellers` in `0017`, where the columns had
      never held data.
      A seller's terms are taken **as a set**, not merged field by field.
      Merging would hand the platform's ₹1,999 free-above threshold to a seller
      who never agreed to it — his ₹150 delivery quietly becoming free on a
      ₹3,650 order, which is the platform giving away somebody else's money. A
      seller who names a fee and no threshold means "always this fee".
      Free delivery is `0` and no terms is `null`; every check is on null
      rather than on falsiness, so a seller who delivers free is not read as
      having said nothing and billed the platform's ₹250.
      **An order to an address the seller does not reach is refused**
      (`SELLER_DOES_NOT_SERVE`). The catalogue is filtered by the pincode a
      buyer browses from, but the address typed at checkout is a separate
      answer and can be another city — without this, browsing from Dharwad and
      delivering to Bangalore places an order the seller only discovers he
      cannot fulfil when it lands. A seller suspended between browsing and
      paying is refused too.
      `geo.delivery_rates` stays for the platform's own stock and for
      serviceability. It is still empty, so platform orders are still the flat
      ₹250.
- [x] 11.8 One seller per cart, enforced server-side (`orders.test.ts`, "one order cannot carry two sellers"). A basket that reaches
      `POST /v1/orders` with two sellers in it is refused — the client is not
      the only thing that can post to that endpoint.
- [x] 11.9 `payouts.ledger_entries` — append-only, the same shape as the
      referral ledger and enforced the same way, by a `BEFORE UPDATE OR DELETE`
      trigger. A balance is `sum(amount_paise)`, never a stored number: a
      stored balance drifts from the events behind it and by the time anyone
      notices there is no way to say which was right. Corrections are new rows,
      and an adjustment must say why.
      One signed column rather than credit and debit columns — summing one
      column cannot disagree with itself, and two columns eventually do.
      **Written when the customer pays, not when the order is placed**, in the
      same transaction as `markPaid`. A seller shown money for an order nobody
      has paid for will ask for it, and being told the figure was provisional
      is worse than never showing it. A paid order with no ledger entry would
      be indistinguishable from one that genuinely owed nobody.
      **A unique partial index refuses a second sale entry per order**, so a
      webhook that arrives twice — or a retry after a timeout — cannot credit
      the seller twice. The database refuses rather than the code remembering
      to.
      The seller is owed everything the customer paid less the platform's cut:
      delivery included because it is his own charge, GST included because he
      is the supplier who remits it. Platform stock writes nothing — there is
      nobody to owe.
      _Nine checks in `test/schema.test.mjs`, including that an entry cannot be
      edited or deleted, and that paying a seller lowers the balance by adding
      a row rather than by changing one._
- [x] 11.11 A seller can actually do something. Before this, approval created
      a seller who could not price a single bag of cement — no endpoint, no
      screen, nothing. `GET /v1/seller/me` is his whole workspace in one read;
      `PUT /v1/seller/pincodes` names where he delivers; `POST /v1/seller/offers`
      prices a product.
      The guard is `requireSeller` **inside the service**, not in the route
      handler: the service is reachable from anywhere in the process, and a
      rule that only exists in a handler is a rule the next caller skips.
      He prices products the platform lists and cannot invent one — that is
      what keeps one bag of cement from existing forty times with forty
      spellings. An MRP below the price is refused: it renders as a
      struck-through number smaller than what is charged, a discount claim that
      reads as a markup. The offer is stored against his own seller id, never
      one sent in the body.
      `canSell` is answered plainly rather than left to be inferred from a null
      commission — a seller with goods nobody can buy sees a broken site rather
      than a missing setting.
- [x] 11.12 `PATCH /v1/admin/sellers/{id}/commission`. Nothing could set a
      commission rate, so **no seller could sell at all** — 11.6 refuses an
      offer whose rate is unset rather than defaulting to one. An admin names
      it after approval, and it is written to the audit log because it decides
      money. Zero is a rate; 2.5 is not, because basis points are whole.
- [!] 11.10 Razorpay Route: each seller onboarded as a linked account, each
      payment split at settlement. **Blocked twice** — on the client's merchant
      KYC, and on every individual seller completing their own KYC with
      Razorpay. Until both, payments land whole in the platform account and
      11.9 records what is owed.

- [x] 11.13 Both frontends send the buyer's pincode. `SessionUser` now carries
      `pincode` — the account said where it is during onboarding and the server
      had it all along without ever sending it, so every device asked again.
      The website already had a location store with a pincode for every
      visitor; its four catalogue reads pass it, and **refetch when the buyer
      moves** — the effects had empty dependency arrays, so changing location
      in the header would have left the previous town's shelf on screen at the
      previous town's prices.
      The app has one `useCatalogue` hook rather than four `useQuery` calls,
      because the pincode belongs in the cache key: four screens sharing
      `['catalogue']` would serve each other a shelf from a different town, and
      the cart would price against it. A "Delivering to" field on the materials
      screen shows which pincode the shelf is for and lets a buyer order to a
      site rather than to their home; the account's pincode is the default.
      _Not persisted in the app — a signed-in buyer gets their account's
      pincode back on every launch, a signed-out one is asked again._

- [x] 11.14 A seller has a screen. `/seller/materials` on the website: where
      he delivers, and what he charges for each product.
      Needed a `GET /v1/seller/products` first — the public catalogue returns
      one row per *offer* and hides any product nobody stocks yet, which is
      precisely the product a new seller most wants to be first to sell.
      The page says **why** nothing is on sale when nothing is: no commission
      rate, or nowhere to deliver, or both, named individually. A seller with
      goods nobody can buy otherwise sees a broken site rather than a pending
      setting. A suspended account is told plainly too.
      Pincodes are typed as one list; commas, spaces and newlines all mean the
      same thing, and a malformed one is refused in the browser before it
      reaches the server that would refuse it anyway.
      _Still missing: nothing links to the page from the seller hub, and there
      is no way to mark an offer out of stock or withdraw it — the endpoint
      takes both, the screen does not offer them yet._

- [x] 11.15 Sellers in the console. An admin could set a commission only by
      hand, and could not **find** a seller at all — approving an application
      created one and then nothing listed it. `GET /v1/admin/sellers` carries
      the two counts that decide whether anything a seller lists can be bought,
      so a quiet seller can be diagnosed without opening him up.
      The screen tells three silences apart, because they look identical from
      outside and need three different actions: suspended, no commission rate,
      or nowhere to deliver. A rate is typed as a percent and sent as basis
      points; 2.505% is refused rather than silently rounded into a number
      nobody agreed to and then billed on every sale. Zero is a rate.
      _Verified against the live database: the list is empty, because no
      application has been approved yet. That is the true answer._

### Found by seeding a real seller, not by testing

A test seller was created end to end against the live database — applied,
approved, given a rate, registered Dharwad, priced cement at ₹365 against the
platform's ₹380. Two bugs came out of it that 184 passing tests had not.

- [x] **A price on the shelf that checkout refuses.** A seller with no
      commission rate cannot be ordered from — the order service refuses rather
      than inventing a rate — and yet his price was on the shelf. Adding his
      cement to a basket and being told `SELLER_NOT_READY` is how it surfaced.
      The catalogue now requires a rate as well as an active seller and a
      registered pincode. Two existing tests failed the moment the rule went
      in, which is what a good fixture does.
- [x] **Every order said "the platform".** `sellerName` was in the contract, in
      the query and joined correctly — and `toOrder` never mapped it, so it was
      absent from the payload entirely. An earlier attempt to fix it edited the
      identically-named line in `toSku` instead. The field is emitted now, and
      two tests hold it there.

- [~] 11.16 **Superseded 2026-09-06 with 11.7** — the platform sets delivery.
      _What was built:_ a seller can set his own delivery charge. The client asked for
      three things a seller controls — his price, his delivery charge, his
      commission — and only two were reachable: 11.7 built the columns and the
      quoting, and then nothing let anybody fill them in. Every seller silently
      fell back to the platform's flat ₹250.
      `PUT /v1/seller/delivery` and a control on his own screen, with **three
      states rather than two**: ours, free, or his own. "Free" and "ours" look
      identical in a single empty box, and reading one as the other bills ₹250
      to a customer who was promised free delivery. Zero goes on the wire as
      zero; ours goes as null; and the page opens on the right choice when a
      free-delivery seller comes back to it.
      A free-above threshold with no charge behind it is refused, because
      delivery would fall back to the platform's rates and the number he typed
      would quietly do nothing. So is "free above nil", which is free delivery
      wearing a disguise.
- [x] 11.17 The seller hub links to that screen — but only once an application
      is actually approved. Offering it to everybody is a link most visitors
      follow to be told they are not a seller.
      _Read from the server's own `approved` rather than the page's status
      field: the frontend's local union still says `full_approved` where the
      API says `approved`, and a cast hides the drift. Worth reconciling; the
      link should not be built on top of it in the meantime._

## 12. The order lifecycle the client described

Agreed 2026-09-06 over WhatsApp; see [DECISIONS.md](../../docs/architecture/DECISIONS.md) for the
model and the reasoning. **None of this is started.** Two answers are still
missing and one of them decides whether money can move at all.

- [x] 12.1 Delivery people exist. There is no delivery side to this system —
      no role, no assignment, no screen, no record. They are **the platform's
      own staff**, confirmed 2026-09-06, not an outside contractor, so they need
      accounts here rather than an integration.
      `users.role` is a Postgres enum of `buyer | agent | admin`, and `agent`
      is already spent on *referral agent* — the people earning ₹400 per
      approved listing. A delivery role is therefore a migration plus a word
      that is not "agent": rider, driver, delivery partner. Choosing "agent"
      makes every later sentence about agents ambiguous, including the ones
      about money. **`driver` it is** — also the more accurate word for
      somebody moving a tonne of steel.
- [x] 12.2 An order can actually move. `orders.status` carries `dispatched`,
      `delivered` and `cancelled` and **nothing writes any of them** — only
      `confirmed`, set by the payment. Until an order can be marked delivered
      the hold cannot start and no seller can ever be paid.
      Now: `confirmed → dispatched → delivered`, with `driver_id`,
      `dispatched_at`, `delivered_at` and how delivery was proven. Taking a job
      and collecting are **one statement**, guarded by the `where` rather than
      by a check the caller made first — a second driver reaching for the same
      order matches nothing, because two drivers at one seller is a wasted
      journey that checking-then-writing cannot prevent. Delivering is scoped
      to the driver holding it and to `dispatched`, so an order cannot be
      delivered twice and the hold clock cannot start twice.
      _Only paid orders appear as jobs. Driving to a seller for goods nobody
      has bought is a wasted morning._
- [x] 12.3 Delivery confirmed by OTP. The customer gives a code to the agent.
      **Show it on the customer's order screen rather than sending an SMS** —
      sign-in OTP is already blocked on DLT registration and a second template
      would need the same approval, so an SMS code cannot be sent yet anyway.
      **When the customer cannot give the code** (answered 2026-09-06): the
      agent delivers per the customer's instructions and uploads the delivery
      photograph, and that stands as the proof. Delivery is still recorded, so
      an absent customer never strands a seller's money.
      _Record which kind of confirmation it was._ OTP given means the customer
      acknowledged receipt; photograph only means goods were left and nobody
      acknowledged anything. A later damage claim against the second rests
      entirely on one photograph taken by our own agent. One column, and it is
      what makes those disputes arguable at all.
- [ ] 12.4 Photographs at both ends, into object storage. The seller
      photographs after loading, the agent after unloading; if one is
      unavailable the other uploads; both sets are kept. **This is what makes
      file storage genuinely unavoidable** — a driver at a gate cannot paste a
      URL, unlike the product catalogue, which can. Deleted when the window
      closes, and that deletion has to be built or "until the window closes"
      quietly becomes "forever".
- [ ] 12.5 Damage, reported within **24 hours** of delivery, verified against
      those photographs, and **replaced** — there are no returns and no refunds.
      The photographs decide who pays: damage visible at loading is the
      seller's, damage appearing only after unloading is not.
      **Settle first, apportion blame later** (client, 2026-09-06): the
      replacement is processed immediately so the customer's order completes,
      and fault is worked out afterwards with whoever carried the goods. So a
      claim must **not** deduct from the seller's balance when it is made —
      money taken from a seller who turns out to be blameless is much harder to
      return than to never take. The platform carries every replacement up
      front and recovers later, which makes this a working-capital line rather
      than a pass-through.
      The agents are **our own staff**, so a settled claim has only two
      endings: a deduction from the seller when the loading photographs put it
      on him, or a cost the platform absorbs when its own agent dropped it.
      There is nobody else to bill. The ledger needs those two plus the pending
      state in between.
- [ ] 12.6 Charges against a seller. Two so far, both deductions from his held
      money: damage he is responsible for, and **redelivery when he is not
      there to load** — the client's words, "his negligence". The ledger's
      adjustment entry already demands a reason, which is what makes a charge
      like this defensible to the seller afterwards.
- [x] 12.7 Hold and release. The whole payment is held from the moment it is
      taken. When the window closes — 2 or 3 days from **delivery**, not from
      payment, and not yet fixed — the seller's share and the platform's
      commission are released together. `payouts.ledger_entries` records what is
      owed but has no notion of when it may leave; it needs a release date and a
      state.
- [x] 12.8 Stock comes down **when payment succeeds**, not when the order is
      placed. Orders cannot be cancelled, so a checkout abandoned before payment
      would otherwise hold stock forever with nothing able to release it. Taking
      it at payment means an abandoned basket never touches stock and no
      cancellation flow is needed for it.
      **`offers.stock_qty` is nullable, and null means the seller does not
      count** — not that he has none. A cement dealer with forty bags wants the
      number kept; a fabricator making to order has no meaningful one, and
      demanding it would mean inventing a figure that goes stale. He keeps the
      plain in-stock switch. Existing offers are all null, so nothing about
      today's behaviour changed.
      _Two checks, deliberately different._ Placement refuses over-ordering
      before any money moves. Payment decrements with `greatest(0, …)`, because
      two customers can pay for the last bag seconds apart and a payment must
      not fail after the money is taken — it clamps, marks the offer out of
      stock, and leaves somebody a phone call, which beats a refund nobody
      asked for. The placement check is what makes that call rare.
      Counting to zero sets `in_stock` in the same statement: two places saying
      the same thing is two places to disagree.
      _Tested against real Postgres rather than in TypeScript, because these are
      SQL behaviours — `greatest`, the CHECK, NULL semantics — and asserting
      them in TypeScript proves only what I believe Postgres does._

## 13. What the client will fill in himself

- [x] 13.1 Categories are a table, not the eight-value Postgres enum. The
      client adds one without a migration, which is the point — a category he
      cannot add without an engineer is a category he does not get.
      The slug stayed the key because `skus.category` already held it and the
      API always sent it, so the eight migrate as themselves and no client
      changes how it reads a product. Migration `0019` seeds them **before**
      the foreign key is added — drizzle-kit wrote the conversion and the key
      and nothing between, which would have made every existing product violate
      it on the spot — and then seeds anything else already in use, so a value
      the enum outgrew cannot fail the migration either.
      _Products now carry `categoryName`, so the app's hard-coded slug-to-title
      map is gone. It went stale the moment the admin could add a category: a
      product in a new one rendered under `undefined`._
- [x] 13.2 An admin product screen: create, edit, retire. **Nothing wrote to
      `catalogue.skus` before this** — no endpoint, no service, no repository;
      the module was a single schema file and the twelve materials were
      inserted by hand.
      Retired, never deleted: orders reference a product and an invoice from
      March has to go on naming what was bought. The screen shows how many
      sellers are pricing each one **before** the decision, because retiring a
      product takes every live offer on it off sale.
      GST is typed as a percentage and sent as basis points. `2800` in a box
      labelled GST invites `28`, which the API would accept as 0.28% — a real
      rate, and not the one meant. Same reason the commission field works this
      way; the API cannot tell those two apart, so the screen has to.
      Refused and tested: a category that does not exist, a SKU code another
      product already holds, and a site-relative image address — the seeded
      twelve store paths like `/ultratech.jpg` that resolve on the website and
      are simply missing in the app, and a new product may not add another.
      _Verified against the live database: 8 categories seeded, 12 products, no
      orphans; a real product added and removed again._
- [x] 13.3 Brands as a list he picks from, if he agrees. Buyers browse
      category → brand → seller, and `brand` is free text, so one brand can
      exist under three spellings and split its own page in three.
      **It did.** The research import put JSW under six spellings — JSW, JSW
      One MSME, JSW Steel, JSW Cement, JSW NeoSteel, JSW Vishwas — so
      twenty-nine products sat on six pages and a buyer browsing by brand found
      a sixth of the range each time.
      `catalogue.brands` now, same shape as categories: a slug products
      reference, a name a person reads, retirement rather than deletion. 167
      spellings became 165 brands — the two that differed only in case folded on
      the way in.
      _Folding the rest is deliberately manual._ JSW Steel and JSW Cement are
      different businesses to a buyer, so merging by name similarity would be as
      wrong as leaving them apart. The Brands tab shows each spelling beside its
      product count, flags pairs where one name starts with another, and lets
      somebody who knows the market decide. A merge moves the products and
      deletes the duplicate in one transaction — deleted rather than retired,
      because nothing references it afterwards and a dead brand in the list is
      one more wrong answer to pick.
      _Two things the foreign key caught._ drizzle-kit wrote the table and the
      key with no data move between them, for the fourth time in this project,
      so every product would have violated it on the spot. And `saveProduct`
      only checked the brand was non-empty, so an admin typing an unknown one
      would have got a raw database error on the product form.
- [ ] 13.4 Product images. The column takes a URL, so the screen can accept one
      and the storage decision can wait — unlike 12.4, which cannot.
- [~] 13.5 Browse as category → brand → sellers in the buyer's pincode. The
      catalogue is flat rows today, one per offer.
      **The sellers half is done** (2026-09-08). Offers fold into products, so a
      bag of cement three sellers stock is one card reading "from ₹365 · 3
      sellers · compare prices", and its page lists every seller cheapest-first
      with an Add each. Brand as a browsable level is still open and waits on
      13.3 — whether brands become a list the client curates.
      _This uncovered a mischarge, not a layout problem._ Checkout reconciled
      the basket by product code, and a map keyed that way keeps only the last
      offer per product — so a buyer picking the ₹365 cement would have been
      billed ₹380 and the order placed against the wrong seller. Invisible
      while every product had one seller; live the moment one had two.
      Fixed by separating what had been collapsed: `id` is the product, what the
      card and URL use; `offerId` is one seller's terms, what the basket holds
      and checkout reconciles. A basket saved before the change has no offer id,
      so its lines are dropped with a warning rather than billed to somebody who
      never agreed to sell them.
      _Verified against a real second seller in production, then every seeded
      row removed._
- [x] 13.6 Outside a seller's area, show his goods as **not deliverable with an
      enquiry**, rather than hiding them as the code does now. The enquiry is
      meant to reach a call centre; the footer number is invented, so route it
      to the support-ticket system that already exists until a real number is.
      Done 2026-09-08, and wider than written: a product with **no offer at
      all** gets the same treatment, which is most of the catalogue since the
      research import. The offer became a `LEFT JOIN` with the
      does-this-seller-reach-you test in its `ON` clause — in the `WHERE` it
      would drop the row and take the product with it, which is the behaviour
      being replaced. Cards read "Price on request" with a **Get a quote**
      button carrying the product name into `/support`.
      _Nothing priceless can reach checkout, and not by a check somebody has to
      remember: a basket line names an offer and these have none. `addToCart`
      takes a `BuyableSKU`, so the compiler refuses at the call site._

### Known gaps worth naming now

- [ ] **TCS under s.52 of the CGST Act.** An e-commerce operator collecting
      payment for another supplier deducts 1% TCS and files GSTR-8. Selling
      through a marketplace is a different tax position from selling your own
      stock, and it is the client's obligation, not a feature. The same page
      already carries the equivalent note for agent commissions under s.194H.
- [ ] **Commission is itself a taxable service.** 18% GST on the platform's cut,
      separate from the GST on the goods.
- [ ] **Refunds have no path at all**, and a split payment makes them harder:
      money that has already reached a seller has to come back from him.
