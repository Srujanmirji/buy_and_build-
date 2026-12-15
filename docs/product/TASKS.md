# Buy & Build — Roadmap & Tasks

Backend detail lives in [apps/api/TASKS-backend.md](../../apps/api/TASKS-backend.md).
This file is the working order of play.

**Legend:** `[x]` done · `[~]` part-done, with what is missing named · `[ ]` not started.

---

## Next up

In order. Each line says why it is where it is, because the order is the useful
part — a list without one just becomes a pile.

1. **[ ] Withdrawal payout execution.** The ledger records what is owed and an
   admin can mark a request paid, but no money moves. Needs Cashfree Payouts,
   so it is gated on the client's Cashfree account below (Razorpay was dropped
   on 2026-12-09, #172).
   Sellers are in the same position: since 2026-12-10 staff record each bank
   transfer against the orders it pays (#203, #205), and a seller sees what
   they are owed and what has been paid (#206), with refunds already netted
   out (#174). The transfer itself is still made by hand.

2. **[x] Seller document uploads.** _Done 2026-09-10, recorded 2026-11-19._
   The wizard's uploads reach the server (`seller-documents.test.ts`), and the
   admin opens each file from the application review. Storage moved to
   Cloudflare R2 on 2026-11-05, behind an explicit `FILE_STORAGE` switch.

3. **[x] Decide what seller approval grants.** _Answered by the materials
   marketplace below:_ an approved application creates a seller, and a seller
   is the only thing that can register pincodes and post material offers.
   Nobody else can. Posting a property or a business stays open to any signed-in
   account, and is still moderated after the fact.

4. **[ ] Premium actually being sold.** The price and the on/off switch are
   admin-controlled, the offer renders from the database, and contact reveal —
   the thing membership is meant to sell — now works on a free allowance the
   admin sets (5 a month until changed). Since 2026-12-15 the launch is free by
   the client's decision: `/premium` shows the admin's price as "free during
   launch" (DECISIONS 2026-12-15). What is missing is the selling: no
   subscription table, no Cashfree subscription flow, and nothing that raises a
   member's allowance above the free one. Not needed until the client decides
   to charge; then gated on the client's Cashfree account below.
   Follow-up: once the API sending `freeMonthlyReveals` is live, make it
   required in `Premium` and `AdminPremium` (openapi.yaml) and drop the web's
   "no number" fallbacks.
   The same gap covers services: **BnB Assured** is no longer offered at all
   since 2026-12-10 (#189), because nothing could take the payment. It comes
   back when the subscription flow does.

5. **[~] Abuse queue and Ads manager.** Abuse is real for property listings:
   buyers report a listing (`POST /:listingCode/reports`) and the admin's Abuse
   Queue resolves them. Since 2026-12-04 projects and builders can be reported
   too (`POST /v1/projects/public/{code}/reports`,
   `/v1/projects/builders/{slug}/reports`), and the Abuse Queue lists, resolves
   and links to them; a project can be taken down from there. Anyone can block
   the person behind a lead, listing, provider, project or builder
   (`/v1/blocks`), which is between two people and never reaches the queue.
   Since 2026-12-05 a material (`POST /v1/catalogue/skus/{skuCode}/reports`,
   on the product page; a seller is named in the note) and a service business
   (`POST /v1/providers/{listingCode}/reports`) can be reported too, signed in,
   one open report per person, with the same three reasons. Their reports live
   in `catalogue.product_reports` and `trades.provider_reports`, and the Abuse
   Queue lists, resolves and links to them; taking one down takes the material
   out of the catalogue or pauses the business with the reason as its feedback.
   Ads are real (2026-12-05): staff run them
   from the admin console's Ads tab (create, edit, pause, delete, image through
   storage), and four property placements read them from `GET /v1/ads` — the
   listing page sidebar, the search sidebar, inline after the sixth result and
   the properties home. With no live ad a slot shows nothing. Self-serve,
   paid ads wait on Cashfree.

6. **[~] Agent workspace.** _Unparked 2026-10-20 — the client wants agents,
   who are paid, kept apart from customers, who are not._ Done: a separate agent /
   promoter login (`/agent/login`); the KYC wizard cut from nine fake steps to four
   real ones that save to `identity.agent_applications` with a real PAN scan
   (Aadhaar card images stopped being collected on 2026-12-10, #182; the number
   is still asked for); an admin review in the KYC tab whose approval creates the paid
   `referral.agents` row and its referral code. Aadhaar is stored as its last four
   digits only. Still missing (checked 2026-11-19): the agent property form
   still passes a hard-coded `DEMO_AGENT_CODE` as the agent's own code
   (`AgentPropertyFormPage.tsx`); its authorization-letter upload still goes
   through `DocumentUploadCard`; agents' payout bank details are never
   collected, so `referral.agents.payout_*` stays empty.


---

## Materials become a marketplace

The client's model, given 2026-08-27: sellers register the pincodes they can
serve, the **buyer's** location decides which sellers they see, and each seller
sets his own price and delivery charge against a different commission. Several
sellers may serve one pincode — it is not exclusive.

That replaces how materials work rather than adding to them. Today the whole of
materials is twelve rows in `catalogue.skus` at one national price, and no
order has ever carried a commission.

Decided: **one product list** with sellers attaching offers to it, and **one
seller per cart** for now.

**Superseded 2026-09-06:** the seller is no longer paid directly. The platform
collects the whole payment, holds it, delivers with its own agents, and releases
the seller's share and its own commission together once the damage window
closes. It also owns the product list outright — the client creates and edits
products, a seller only picks one, states his stock and sets his price. See
[DECISIONS.md](../architecture/DECISIONS.md), both 2026-09-06 entries, for the full model and
what it supersedes.

The numbered work is [apps/api/TASKS-backend.md § 11](../../apps/api/TASKS-backend.md).
What is needed from the client before any of it shows a buyer anything:

- [ ] **The first sellers** — names, GSTINs, and the pincodes each one serves.
      Until one exists, a buyer in every pincode sees an empty shop.
- [ ] **The commission rate**, per seller or as a default. Nothing can be billed
      until somebody says what the cut is.
- [ ] **Who owns the existing twelve materials.** They become the first
      products; either a seller owns them or they stay the platform's.
- [ ] **The product categories.** Twelve proposed; the client is entering the
      products, so they should match how he thinks about his stock. Blocks the
      product screen, which blocks everything he wants to do.
- [x] **Whether brands become a list too.** They did: the admin console has a
      Brands tab, and three spellings of one brand can be merged into one.
- [ ] **The hold period** — 2 days or 3, from delivery. Not fixed.
- [ ] **Who pays for damage that happens in transit.** Loading is the seller's
      responsibility and unloading is the platform's, so damage appearing only
      after unloading is the platform's own cost, not a deduction from the
      seller. Asked, not yet confirmed.
- [ ] **How the delivery charge is worked out** now that the platform delivers.
      Quantity matters — five bags and five hundred cannot cost the same — and
      it is now the platform's cost line rather than the seller's.
- [ ] **A real support phone number.** Goods outside a seller's area show an
      enquiry option meant to reach a call centre. The number in the footer of
      every page is invented, so the feature has nowhere to land.

- [x] **Account deletion (App Store 5.1.1(v), Google Play).** _Done 2026-12-04._
      In the app (Account › Delete account), on the website (Account ›
      Profile) and a public `/delete-account` page for Play's web link. A
      fresh OTP confirms it; personal details are erased, listings and
      businesses archived, orders and ledgers kept anonymised for GST.
      Blocked while an order is undelivered or money is owed. Each module
      erases its own part (`*/account-erasure.ts`) in identity's transaction.

## Waiting on the client, not on code

These have long lead times and block work that cannot start without them. They
are first on this page for that reason.

- [ ] **Cashfree merchant KYC and live keys** — needs business PAN, GST
      certificate, bank proof. Cashfree replaced Razorpay on 2026-12-09 (#172):
      payments, refunds (#173) and the signed webhook are built and tested
      against sandbox, so this blocks _taking real money_, not the work. Going
      live also needs the webhook URL registered in Cashfree's dashboard.
- [ ] **DLT sender registration** — days to weeks. Blocks live OTP SMS.
- [ ] **Registered business address** — legally required, currently a
      placeholder visible on the live site.
- [ ] **Grievance officer name** — same, and Cashfree's review reads these pages.
      Both are one edit in `contact-details.ts`; the privacy policy and the
      Contact page take them from there.
- [ ] **The legal entity's name** (and GSTIN, if it is to be shown). Cashfree's
      KYC matches the company on the PAN and GST certificate against the site,
      and no page names it yet.
- [ ] **Refund/cancellation and shipping/delivery policies.** Cashfree's review
      expects both pages. Their wording waits on the hold period, who pays for
      transit damage and how the delivery charge is worked out (Materials,
      above). The Terms also describe subscriptions that are not sold yet.
- [ ] **A working support phone number.** The invented `1800 123 4567` is no
      longer shown: `SUPPORT_PHONE` is null and every place that would show a
      phone line hides it (2026-12-09). So the site has no number at all until
      the client gives one somebody answers.
- [ ] **Which domain is real.** Every support address on the site is
      `@buybuild.in`, while the app is `in.buynbuild.app` and the brand is
      written "Buy N Build". If the domain is wrong then support@, grievance@
      and seller-support@ all go nowhere. All four now live in
      `apps/web/src/shared/lib/contact-details.ts` — one edit once the answer is known.
- [~] **One brand name.** Mostly settled in practice: on the website,
      "Buy N Build" appears 146 times and "Buy & Build" 5 (counted 2026-11-19).
      Confirm "Buy N Build" and fix the last five.
- [ ] **Subscription pricing** — needed to check the referral economics stand up
      at ₹400 per approved listing.
- [ ] **Who delivers** — the platform's own drivers, or sellers' trucks. Blocks
      the driver screens, driver areas and photo proof; until then a delivery
      the customer is absent for is refused (#161).
- [ ] **Cash on delivery: build it or drop it.** Checkout says "pay online" and
      unpaid orders expire (#208); the final wording waits on this.
- [ ] **A lawyer's answer on RERA.** Which listings need a RERA number (resale
      in a registered project, plots, commercial), whether agent RERA is
      mandatory, and whether showing an agent's number is allowed. The number
      is already collected on under-construction sale listings (#237) and from
      agents, with staff verifying it (#241, #244).

---

## Done

### Shipped 2026-12-05 to 2026-12-14

Recorded 2026-12-14 from the merged pull requests (#134 to #264). Grouped by
area; the numbers are the pull requests.

- [x] **Payments move to Cashfree** (#172). Admin refunds through Cashfree
      (#173), full or partial; a refund takes the seller's share back pro rata
      and cancels an undelivered order refunded in full (#174). A closed
      payment popup says unpaid only when Cashfree says so (#197). Money paid
      against an order that can no longer take it is held, and staff refund it
      from the admin console (#256).
- [x] **Orders.** Buyers can cancel an unpaid order and stale ones expire daily,
      on the API, website and app (#208, #211, #212). Checkout shows the
      server's own delivery charge from a quote endpoint, never a guess
      (#202, #223, #239). A basket from several sellers becomes one order per
      seller on the website and in the app (#176, #255), and the website keeps
      the orders already placed when one seller fails (#259). A dropped
      connection can no longer turn a checkout into two orders, on either
      (#184, #262, #263). Buyers see partial refunds (#261). Buyers and sellers
      are told when an order is cancelled or refunded (#254).
- [x] **Sellers' money.** Sellers see the orders placed with them (#180).
      Payouts are recorded against the orders they pay, and a seller sees a
      statement of what is owed and paid (#203, #205, #206, #209). A seller an
      admin disables stops selling (#178).
- [x] **Delivery.** An admin Deliveries page for paid orders not yet delivered
      (#233). The buyer sees their delivery code on the web and in the app
      (#183); a code locks after five wrong tries and a refunded order is never
      delivered (#199). Drivers see a buyer's name, phone and address only after
      taking the job (#198).
- [x] **Posting a property, rebuilt.** The new onboarding form on the API and
      website: property types and terms, residential, commercial, plot, PG and
      flatmate details, buyer requirements, server drafts that resume on any
      device, amenities, photo tags, floor plans, a YouTube link, a review step
      and a second contact number (#204, #207, #210, #213, #227 to #230, #232,
      #234, #238, #242, #243, #245 to #247). The app's posting wizard runs on
      the same drafts (#248, #249, #251, #257, #258). Agent listings wait for
      approval (#213).
- [x] **Listings.** Listings nobody confirms expire after a reminder, and owners
      renew them on the web and in the app (#231, #235, #236). The RERA number
      on under-construction sale listings (#237), and agents give theirs for
      staff to verify (#241, #244). Moderators see a listing's content before
      keeping it, can find any listing by code, owner phone or text, and take
      any live listing down with a reason (#192 to #195). New photos or video
      put a reviewed listing back in review (#179).
- [x] **Services.** Owners edit, pause, resume and unlist a business and edit
      packages in place, on the web and in the app (#217, #218, #220 to #222,
      #224). The Verified badge comes only from checks our team approves against
      evidence the owner sends (#225, #226). Packages refuse phone numbers
      (#181). The 31 construction contractors are listed (#185). BnB Assured is
      no longer offered until it can be bought (#189).
- [x] **Notifications.** An inbox (#137), sent to phones as Expo pushes, with
      device tokens registered and removed (#240, #250, #253).
- [x] **Accounts and privacy.** Deleting an account closes open service work and
      tells the other side, erases what the person wrote and their files, and
      removes their name and phone from their orders (#214 to #216, #219); only
      orders that can still arrive block deletion (#196). Aadhaar card images
      are no longer collected from agents or sellers (#182).
- [x] **Ads** run from the admin console in four property placements (#134), and
      a material or a service business can be reported (#136).
- [x] **Launch safety.** Payments, sign-in limits, dev data and security fixes
      (#140, #151); a database health check, migrations before each deploy,
      timeouts and runbooks (#144); the web app served from Railway (#138);
      request ids in the logs (#166); keyboard focus and axe checks on the
      public pages (#158, #160, #164); end-to-end tests for sign-in, contact
      reveal and checkout (#171); flaky tests fixed at their races (#200, #252,
      #264).

### Shipped 2026-10-21 to 2026-11-10

Recorded 2026-11-19 from the commit history; nothing here was on the list
above when it was built. The services work merged from `main` on 2026-11-19
has its own section below.

- [x] **Properties marketplace redesign.** A results page built around a wide
      listing row, compare, tools and reference navigation. A two-column listing
      page with a photo mosaic, a sticky price card, an owner card, similar
      properties, locality insights, nearby places (Google Places), a Google
      map with the pin placed where the poster put it, and a video streamed in
      pieces.
- [x] **Posting a property.** A five-step guided form with a live preview, a
      listing strength score, edit links, price details, furnishing items with
      counts, house rules, amenities that follow the kind of property, a map
      pin, photos and video. Owners post from the website as well as the app.
- [x] **More property kinds.** PG and co-living (who it is for, meals,
      sharing); builder floor, serviced apartment, farmhouse, hospitality;
      super built-up area, area units, sale charges, and how the title is held.
- [x] **New projects and builders.** In the API and on the website, with
      review, RERA-verified and verified-builder marks, and a New Projects menu.
- [x] **Owner tools.** Edit, pause and permanently delete a listing; a Manage
      menu on each card; status tabs on My listings and Leads; lead statuses
      (New, Called, Visit done, Not interested), notes, a date range and CSV
      download; the owner sees who asked for their number and is told.
- [x] **Buyer tools.** Shortlist, saved searches with new-match alerts,
      recently viewed, My activity, area, with-photos, 1 RK and parking filters,
      and paging through results.
- [x] **Trust marks.** Verified-owner and seller verification badges, a
      staff-granted Verified Agent badge, posted-by filters, and who posted a
      listing and since when. DigiLocker groundwork only — not connected.
- [x] **Services marketplace.** Providers and experts, contact by subscription
      (a locked card never carries a phone), area and rate filters, profile
      cards with portfolio and reviews.
- [x] **The app catches up.** Website look, home layout and bottom tab bar,
      search filters, saved searches, listing video and map, photos and
      furnishing on the post form.
- [x] **File storage on Cloudflare R2.** With a copy-to-R2 script and an
      explicit `FILE_STORAGE` switch. Listing photos served as small WebP copies
      with metadata stripped.
- [x] **Performance and capacity.** Per-IP rate limits (reads and writes
      counted apart), Redis as a bounded LRU cache for public reads, server-side
      paging of the materials catalogue with `pg_trgm` search, several API
      processes per replica, the website rendered in Singapore with home and
      materials edge-cached, a static map until tapped, images cut from 19 MB
      to 2.7 MB, self-hosted fonts.
- [x] **Ops.** Nightly Postgres backup to R2, keeping 30 days; backend tests
      split across three CI runners; Vercel Analytics and Speed Insights after
      cookie consent; a load test run against the API.
- [x] **Module boundaries enforced.** A test fails on any new cross-module
      schema or repository import; reveals reads listings and providers
      through their services.

### Services marketplace, round 1 (2026-11-07 to 2026-11-15)

Merged from `main` (PRs up to #94). Plans are in
[docs/superpowers/plans/](../superpowers/plans/).

- [x] **Directory redesign.** Photo banner with search and category chips, a
      Services mega menu in the header, minimal provider and expert cards, an
      area dropdown and a rating filter (`minRating`). No prices, fees or
      booking anywhere; experts list without consultation modes.
- [x] **One trust badge per card.** "BnB Assured" (subscribed and verified) or
      "Verified".
- [x] **"I'm interested" replaces Send enquiry.** The customer picks a
      service; the business sees counts, services and areas, never names or
      numbers. `trades.provider_interests`, a 30-day count on search results,
      My interests for customers and My business for owners.
- [x] **Professional onboarding.** A four-step guided flow for service
      providers and expert advisors (business and trade, service area, details,
      review), on the existing account sign-in, with drafts that survive a
      reload and resume for an existing listing. "Join as a professional" in
      the header.
- [x] **Service taxonomy.** Earthing, demolition and construction machinery
      added; old filter labels aliased so existing URLs keep working; expert
      roles shown apart from specialisations; registration trades grouped by
      catalogue niche. The shared list lives in
      `packages/contracts/service-taxonomy.ts`.
- [x] **The client's directory filters** (his "Sheet1") applied to the
      directory, in `features/services/directory-catalogue.ts`.
- [x] **Web layering check** runs on Windows and the code obeys it.
- [~] **Migrations 0052 and 0053** (interests, taxonomy gaps) are tested against
      throwaway databases. Whether they have been applied to production is not
      recorded — check before relying on the new categories live.

### Admin console on real data

- [x] **Dead controls.** The Budget filter now filters — the server takes a
      price range, matched against whichever column the listing prices in.
      Inert buttons are gone or given a job: the global admin search that
      searched nothing, the bell over no notifications, `Export Report`, and
      the App Store badges for an app that does not exist.

- [x] **Seller documents are honest.** The wizard no longer claims uploads
      succeeded. It says documents are collected separately and lists what to
      have ready.

- [x] **Support tickets.** The form waited 600ms, invented a reference and
      threw the message away. Tickets are now stored, reachable signed-out,
      rate-limited to five an hour per address, and answered from the console —
      and cannot be marked answered without recording what was said.

- [x] **Property detail page.** One source now. The rich half rendered gallery,
      amenities, nearby landmarks and floor configurations from a fixture —
      fields no listing has — so it could only ever show the two invented
      properties it shipped with, both reachable by URL and indistinguishable
      from real ones.

- [x] **Seller application review.** Approve, reject or ask for more, with a
      reason required for the last two. Resubmitting clears the previous
      decision. Every outcome is recorded in the audit log and shown to the
      applicant.

- [x] **Seller applications.** `identity.seller_applications`, one per account,
      replaced on resubmission. Aadhaar and bank account are stored as their
      last four digits only; PAN is format-checked and never sent out.
      Documents are not stored — there is no file storage — so applications
      arrive without them.

- [x] **Accounts.** Real users with what each has actually posted and ordered,
      searchable and filterable by role. Disabling works and takes effect at
      once — `users.disabled_at` was already enforced at sign-in and on every
      authenticated request; nothing could set it. Disabling your own account
      is refused.

- [x] **Contact reveal.** `reveals.contact_reveals`, five a month, counted per
      calendar month. Re-revealing something is free, enforced by a unique
      constraint. The allowance cannot be raced — the user row is locked for
      the count and the insert; six concurrent requests against a quota of five
      granted exactly five.
- [x] **Financial ledger.** Collected and awaiting payment kept apart. Fixed the
      dashboard revenue tile, which summed unpaid orders and reported ₹22,722
      collected when nothing had been paid.

- [x] **Audit log.** `audit.entries`, append-only via a BEFORE UPDATE OR DELETE
      trigger — verified from a direct database connection, not just the API.
      Replaced two invented activity feeds.
- [x] **Delivery areas.** Per-pincode fee, free-above threshold and
      serviceability over `geo.delivery_rates`, which existed empty and unread
      while every order in India was a flat ₹250. Checkout enforces it; a
      pincode with no row keeps the default.
- [x] **Premium membership settings.** Admin sets the price and the free-month
      count, or switches membership off — which removes it from all five places
      it appears. Price changes notify signed-in members once, tracked on the
      account rather than in localStorage.
- [x] **Homepage featured sections.** Materials, properties and services now
      come from the catalogue, the listing search and the provider directory.
      They were three invented properties, three invented materials and three
      invented services, with a Reveal button that handed out a hard-coded
      phone number.


### Frontend foundation (TASK 01–06)

All completed against fixtures and localStorage. Real data came later.

- [x] **TASK 01 — Frontend Foundation.** pnpm workspace, Turborepo, Vite React 19, Tailwind, router, error boundary, testing.
- [x] **TASK 02 — Design Tokens & UI Primitives.** `Button`, `Input`, `Badge`, `Card`, `Tabs`, `Modal`, `Skeleton`, `EmptyState`, `ContactPanel`.
- [x] **TASK 03 — Application Shell & Navigation.** `AppShell`, desktop and mobile headers, bottom nav, footer, skip link.
- [x] **TASK 04 — Homepage & Discovery.** Hero, marketplace pillars, featured discovery, how-it-works, premium banner, `formatINR`.
- [x] **TASK 05 — Feature Routes.** `/materials`, `/properties`, `/services`, `/auth`, `/account`, `/seller`. Contact gating as built here is gone from the properties list — the public API sends no phone number at all, so there is nothing to gate; contact moved to the listing's own page.
- [x] **TASK 06 — Admin Portal & Detail Modals.** `/admin` with KPIs, moderation queue, masked-Aadhaar KYC review, audit logs.

### Making it real

- [x] **Checkout flow.** Cart survives navigation, delivery details, GST and
      delivery breakdown. Superseded by **Orders are real** below, which
      replaced the browser-generated reference with a real order. Still no
      payment is taken, and the page says so.
- [x] **Error pages.** 404, 500, server busy, unreachable, maintenance,
      offline, 403, 401 — each addressable at `/error/…`, plus a route error
      boundary. Previously a thrown route error showed React Router's developer
      screen to users.
- [x] **Sign-in rebuilt.** Phone OTP only. The email tab, Quick Demo switcher,
      and the Google and WhatsApp buttons each signed a fixture user straight
      in with no OTP — four ways past the login.
- [x] **Database live.** Drizzle schema on Railway Postgres; 19,586 pincodes
      across 37 states loaded from the India Post dataset.
- [x] **Onboarding persists.** Answers save server-side, so a returning user is
      not asked the same five steps again on every device.
- [x] **Referral money server-side.** Balance is `sum(points)` over an
      append-only ledger, so an agent can no longer set their own. Withdrawals
      take no amount from the client.
- [x] **Admin role gate.** `requireAdmin` on every admin endpoint. There was no
      role check anywhere on the API before this — only a client-side guard
      that hid a button.
- [x] **Signing out works.** It was a link that navigated: the session cookie
      is HttpOnly, so the browser could not clear it and the server kept
      accepting the token — pressing back put you back in the account. Logout
      now revokes the token server-side, and a buyer has a sign-out at all,
      which they previously did not.
- [x] **Your own profile.** `GET`/`PATCH /v1/auth/me`. Phone, role and
      onboarding status are not editable by the account that would benefit.
- [x] **Location covers India.** Any district or pincode from the 19,586 the
      database holds, or the browser's own position. It was five hard-coded
      cities, and declining the GPS prompt silently moved you to Hubballi.
- [x] **Orders are real.** Checkout places an order the server prices from its
      own catalogue and stores. It previously invented a reference in the
      browser and told nobody. The request carries SKU ids and quantities only —
      no amount crosses the wire — so a customer cannot name their own price.
      Catalogue prices seeded for the twelve materials SKUs; GST applied per
      line, because cement is taxed at 28% and steel at 18%.
- [x] **Crashes are visible.** `ErrorBoundary` had a TODO where reporting
      belongs, so a production failure was invisible unless a user mentioned it.
      Crashes now post to the API and land in the log drain that already exists.
      No query strings, no form values, no user id — a stack trace is already a
      lot of someone's session.
- [x] **Customers can see their orders.** `/account` lists what they placed,
      with the breakdown as it was stored rather than recomputed from today's
      catalogue — an old invoice does not change when a price does.
- [x] **The referral programme is the database's.** The admin console read
      localStorage, so raising the withdrawal threshold raised it in one browser
      and "pause redemptions" paused nothing. And the seller-facing code input
      checked a local list of agents, so the only real agent's code — BNBLIVE1 —
      was rejected as invalid the moment anyone typed it, and the award logic
      never ran. Both talk to the server now.
- [x] **Footer links are data.** 81 links across six route blocks became an
      array and a `.map()`; 892 lines became 196 plus 225 of data.
- [x] **Shadows actually render.** 115 uses of `shadow-xs`, `shadow-2xs` and
      `backdrop-blur-xs` were Tailwind v4 names on a v3.4 project, emitting no
      CSS. Every card had been sitting flat since it was written.
- [x] **Tradespeople can list themselves.** A plumber had no way onto a
      plumbing marketplace — the directory held four seeded demos and nothing
      could add a fifth. A short form lists a business immediately; being listed
      is not being verified, and the form says so instead of implying the badge
      comes with the submission. One business per person per trade.
- [x] **The KYC queue is real, and empty.** It showed one fabricated applicant
      with a masked Aadhaar, sr-only spans included so the tests passed. It
      reads `identity.agent_applications` now — which is empty, because the
      wizard still saves to the applicant's browser. An empty queue is the true
      answer and a more useful one than an invented backlog. PAN is returned as
      its last four digits only; the full number never leaves the server.
- [x] **Payments, built against Razorpay test mode.** The whole flow — open a
      payment, collect it, verify it, mark the order paid — works without
      merchant KYC, because test keys are issued immediately. Going live is
      swapping `rzp_test_` keys for `rzp_live_` ones, not a project. With no
      keys set, checkout falls back to collecting on delivery and says so.
      _Not done: refunds, and a webhook so a payment still lands if the customer
      closes the tab mid-redirect._ _Superseded 2026-12-09: Cashfree replaced
      Razorpay (#172) with its signed webhook and a reconciler, and refunds
      followed (#173)._
- [x] **Agents sign in like everybody else.** The agent login authenticated
      nobody — it took a phone or an email, ignored both, and walked into the
      workspace; the comment in it said "Integrated mock auth entry". The guard
      behind it read localStorage, so one key in DevTools opened the dashboard,
      earnings and listings. It asks the server now, and /agent/login hands over
      to the ordinary phone OTP sign-in.
- [x] **The admin dashboard counts real things.** Its KPIs were fixed numbers —
      ₹4.2M revenue, 1,248 verified sellers — with sr-only spans beneath them so
      the tests would pass against the invention. They come from the database
      now. The System Health panel is gone rather than fixed: it reported uptime
      and API latency nothing measures, and beside real figures that is worse
      than it was alone.
      The sidebar badges count real queues too — they read a permanent "84",
      "45" and "12" against queues that were empty, and three badges that never
      clear teach an admin to ignore the one that matters. A zero now shows no
      badge at all.
      _Still fixtures: the audit log and the locality manager._
- [x] **Product pages read the catalogue too.** The grid went server-side but
      the detail page kept a hard-coded copy, so a repriced product showed one
      number on the shelf and another on its own page — with checkout billing a
      third. A product added by an admin also had no detail page at all.
- [x] **Materials browse from the catalogue.** The page reads the same rows
      checkout bills from, so a price change is one UPDATE rather than a code
      change, and the shelf can no longer disagree with the invoice. Images,
      badges, delivery times and ratings moved into the table with the prices.
- [x] **The trade directory is real.** `/services` renders published providers
      from the database, ranked by average rating rather than by rating total,
      so fifty three-star reviews no longer outrank ten fives. Each provider has
      a page of its own; it was a modal populated from a fixture, so every card
      opened the same person. One card also displayed a masked phone number
      belonging to nobody — the public endpoint sends no contact details at all.
- [x] **Buyers can browse real listings.** `/properties` renders what the
      database holds, filtered and sorted by the server, with the filters in the
      URL so a filtered page can be shared and indexed. It previously showed two
      hand-written cards above the line "Showing 1,245 listings", and every
      filter on the page was decoration. Needed a public read API —
      `GET /v1/listings/search` and `/v1/listings/public/{code}` — which was
      also the missing link that had kept every published listing invisible to
      buyers. Those endpoints share one column list so they cannot drift into
      exposing a seller's identity, exact address or phone number.
- [x] **Agents post through the app.** The form publishes to the server and the
      listings page shows what the server actually has, including the reviewer's
      note when something was taken down. Drafts stay local while being written
      — that is one person's unfinished work — but submitting is real.
- [x] **Listings and post-publish review.** Listings go live the moment they are
      submitted — sellers do not wait on a queue. An admin queue still lists
      everything live-but-unreviewed so bad listings can be taken down, and the
      ₹400 award fires when a listing passes review rather than when it is
      posted, because posting is something an agent can cause at will. Guarded
      in the database: one award per listing, no self-referral, amount pinned to
      settings.

---

## Known gaps worth naming

Not scheduled, but real, and easier to fix now than after launch.

- [ ] **TDS on referral commission.** Once an agent passes roughly ₹15,000 in a
      year, s.194H requires tax deducted at source. A compliance obligation, not
      a feature.
- [ ] **GST rates need confirming.** Cement was seeded at 28% and everything
      else at 18%. Those are my reading of the slabs, not the client's — and
      they decide what every customer is charged. Since 2026-12-10 (#188) no
      copy or script states a rate: GST is set per product in the admin
      console, imported products arrive at 18% and inactive, listed as
      "Unconfirmed 18% GST". Existing cement rows still need re-rating there. The competitor research in
      `docs/research/` carries no GST or HSN data, so it does not help here.

- [ ] **Competitor pricing exists, and must not be used to price anything.**
      Two research workbooks in `docs/research/` cover ~21 Indian platforms.
      They are AI desk research, not a crawl: the two files give the same JSW
      rebar two different prices on the same day, both marked OBSERVED, and the
      page they cite shows no price publicly at all. One of them says so about
      itself and leaves prices blank where they were not visible; the other
      fills every one in.
      Useful for the category taxonomy and as a sanity check on our own numbers
      — our cement at ₹380/bag sits inside their observed ₹375–₹395. Nothing in
      them may reach `catalogue.skus`. See `docs/research/README.md`.
- [x] **The test suite tells the truth again.** `pnpm test` at the root exited
      1 while reporting 300 passes, which teaches everybody to ignore it. The
      cause was a real defect rather than a test problem: `SellerPage` fetched
      the existing application with `.then()` and no `.catch`, so an unreachable
      server became an unhandled rejection **and the page quietly showed a
      blank form** — inviting a second application from somebody who had
      already sent one, which is the exact thing that fetch exists to prevent.
      It now says it could not check, on the landing as well as in the wizard,
      because the landing is where the button is.

- [x] **The seller status screen told applicants nothing, or told them a
      fiction.** It switched on `under_review`, `personal_approved` and
      `full_approved` — words the API has never sent. Its vocabulary is
      `submitted`, `identity_review`, `professional_review`, `approved` and so
      on; only two overlapped, and a cast in SellerPage hid the drift. So an
      **approved applicant saw an empty card**: no icon, no heading, no
      explanation, every branch false.
      Three inventions went with it. Anybody asked for more information was
      told their GST certificate was blurry — hard-coded, whatever the reviewer
      had actually written, which sent people to fix a document that was never
      the problem while the real note sat unread in the payload. A missing
      reference number rendered as `BNB-SELLER-2026-8891` and a missing date as
      `Oct 24, 2026`. And a **"Dev Status Preview Simulator"** shipped to real
      applicants, letting them change their own displayed application status.
      One mapping from the server's words now, tested against every status the
      API can send, with an unknown one reading as "under review" rather than
      as a blank screen. The local union was corrected rather than cast over.

- [ ] **Error reporting is first-party only.** A crash now reaches the server
      log, which is enough to know it happened. It is not enough to group,
      alert on, or see a release trend — `reportClientError` is the seam Sentry
      would plug into when the client wants one.
- [x] **Five types model one ad** across the four ad subsystems, with different
      field names for the same concept. _Fixed 2026-12-05:_ the fixture types
      went in October; ads are now one `ads.ads` row and one `AdminAd` /
      `PlacementAd` contract.
- [x] **Two sidebar ad components are byte-identical** apart from a border
      radius and a CTA label. _Fixed 2026-12-05:_ every placement renders
      through one `AdSlot` component.
