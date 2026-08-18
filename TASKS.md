# Buy & Build — Roadmap & Tasks

Backend detail lives in [backend/TASKS-backend.md](backend/TASKS-backend.md).
This file is the working order of play.

**Legend:** `[x]` done · `[~]` part-done, with what is missing named · `[ ]` not started.

---

## Next up

In order. Each line says why it is where it is, because the order is the useful
part — a list without one just becomes a pile.

1. **[ ] Filters in the URL, on properties and services.** Both read filters
   from React state, so a filtered page cannot be shared or indexed. AGENTS.md
   already requires this, and for a marketplace those URLs are acquisition
   traffic.

2. **[ ] Agent applications (KYC) → API.** The seven-step wizard writes to
   localStorage. `identity.agent_applications` is ready and waiting.
   _Note: store Aadhaar last-4 only — never the full number._

3. **[ ] Withdrawal payout execution.** The ledger records what is owed and an
   admin can mark a request paid, but no money moves. Needs Razorpay payouts,
   so it is gated on the client's KYC below.

4. **[ ] `GET /v1/auth/me` and logout.** Both are specified in `openapi.yaml`
   and neither is implemented. Sessions currently have no way to end.

---

## Waiting on the client, not on code

These have long lead times and block work that cannot start without them. They
are first on this page for that reason.

- [ ] **Razorpay merchant KYC** — days to weeks. Needs business PAN, GST
      certificate, bank proof. Blocks payments and referral payouts.
- [ ] **DLT sender registration** — days to weeks. Blocks live OTP SMS.
- [ ] **Registered business address** — legally required, currently a
      placeholder visible on the live site.
- [ ] **Grievance officer name** — same, and Razorpay's review reads these pages.
- [ ] **Subscription pricing** — needed to check the referral economics stand up
      at ₹400 per approved listing.

---

## Done

### Frontend foundation (TASK 01–06)

All completed against fixtures and localStorage. Real data came later.

- [x] **TASK 01 — Frontend Foundation.** pnpm workspace, Turborepo, Vite React 19, Tailwind, router, error boundary, testing.
- [x] **TASK 02 — Design Tokens & UI Primitives.** `Button`, `Input`, `Badge`, `Card`, `Tabs`, `Modal`, `Skeleton`, `EmptyState`, `ContactPanel`.
- [x] **TASK 03 — Application Shell & Navigation.** `AppShell`, desktop and mobile headers, bottom nav, footer, skip link.
- [x] **TASK 04 — Homepage & Discovery.** Hero, marketplace pillars, featured discovery, how-it-works, premium banner, `formatINR`.
- [x] **TASK 05 — Feature Routes.** `/materials`, `/properties`, `/services`, `/auth`, `/account`, `/seller`, with contact gating.
- [x] **TASK 06 — Admin Portal & Detail Modals.** `/admin` with KPIs, moderation queue, masked-Aadhaar KYC review, audit logs.

### Making it real

- [x] **Checkout flow.** Cart survives navigation, delivery details, GST and
      delivery breakdown, quotable order reference. No payment is taken and the
      page says so.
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
- [x] **Orders are real.** Checkout places an order the server prices from its
      own catalogue and stores. It previously invented a reference in the
      browser and told nobody. The request carries SKU ids and quantities only —
      no amount crosses the wire — so a customer cannot name their own price.
      Catalogue prices seeded for the twelve materials SKUs; GST applied per
      line, because cement is taxed at 28% and steel at 18%.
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
- [ ] **GST rates need confirming.** Cement is seeded at 28% and everything
      else at 18%. Those are my reading of the slabs, not the client's — and
      they decide what every customer is charged.
- [ ] **Materials still browse from fixtures.** The catalogue API exists and
      checkout uses it, but `MaterialsPage` still lists the hard-coded twelve.
      Adding a SKU means editing code.
- [ ] **No error reporting.** `ErrorBoundary` has a TODO where Sentry should be.
      Production failures are currently invisible.
- [ ] **`Footer.tsx` is 892 lines** of hand-written links — a data array and a
      `.map()` would be roughly 150.
- [ ] **Five types model one ad** across the four ad subsystems, with different
      field names for the same concept.
- [ ] **Two sidebar ad components are byte-identical** apart from a border
      radius and a CTA label.
