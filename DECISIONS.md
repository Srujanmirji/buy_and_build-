# Decisions

Why things are the way they are. Newest at the top.

Write an entry when you make a choice someone (including the AI, including future you) might reasonably want to undo. This is what stops an AI from helpfully "fixing" something you did on purpose.

---

## 2026-08-22 — One React Native codebase, Android first

**Decision:** The mobile app is React Native via Expo — **one** codebase in
`app/src/`, shipped to both platforms. Android goes to the Play Store first;
iOS follows once it is live.

`app/android/` and `app/ios/` exist, but they are native build output that
`expo prebuild` generates from `app.json`, plus per-platform store notes. **No
screen, component or API call goes in either.** Native configuration is changed
in `app.json` or through an Expo config plugin — an edit made directly to a
generated file is silently lost the next time anyone prebuilds.

**Why Expo:** the API is contract-first, so the app imports the same
`@buybuild/contracts` types the website uses and stops compiling when an
endpoint changes shape. That is what makes a second client affordable. A
separate Swift app would need Swift types generated from `openapi.yaml` and
would not get Android at all.

**Why Android first:** the client asked for it. It is also cheaper ($25 once
versus $99 a year), reviewed in hours rather than days, and it defers Apple's
requirement to implement Sign in with Apple, which applies to any app offering
phone sign-in and does not exist on the Play Store.

**Rejected:** two hand-written apps, one per platform. It is the structure the
request implied and it would throw away the reason for choosing React Native —
every screen written, tested, fixed and reviewed twice, forever.

**Revisit if:** the app needs native capability Expo cannot reach even through
a config plugin, or iOS becomes the priority before Android ships.

---

## 2026-08-22 — Sessions travel as a cookie on web, a bearer token in the app

**Decision:** `POST /v1/auth/msg91/verify` takes `client: browser | native`. A
browser gets an HttpOnly cookie and `sessionToken: null`. A native app gets the
token in the response body and **no cookie**. Every endpoint reads either, with
an explicit `Authorization` header winning over a cookie.

**Why:** the HttpOnly cookie is what stops a script that has gained a foothold
on the website from reading the session and using it elsewhere. A native app
has no such protection to lose, and no dependable cookie jar across app
restarts — the `__Host-` prefix is a browser rule. So the app holds the token
itself, in the Keychain via `expo-secure-store`.

The two are exclusive on purpose. Setting a cookie **and** returning the token
would hand every browser a readable copy of the exact thing the cookie exists
to hide.

**Rejected:** returning the token to everyone and letting each client decide.
That silently weakens the website to make the app slightly simpler, and the
weakening is invisible until someone finds an XSS.

**Revisit if:** the app ever needs refresh tokens with short-lived access
tokens. The session table already stores a SHA-256 hash rather than the token,
so that change is contained.

---

## 2026-08-22 — The app's OTP is sent by the server, not a browser widget

**Decision:** `POST /v1/auth/otp/send` asks MSG91 to text a code, and
`/v1/auth/msg91/verify` now accepts **either** the website's widget
`accessToken` **or** the app's `phone` + `code`. Both resolve to a verified
phone number; everything downstream — the lock check, the account lookup, the
session — is identical.

**Why:** MSG91's OTP widget is a browser SDK. It cannot run in React Native, so
the app has no way to obtain an access token the way the website does.

Server-sent is also the better half of the two. The code never reaches this
server — MSG91 generates, sends and checks it — so nothing here can log it by
accident, and the client never holds a token that proves it verified. The auth
key stays where it already was, and the app gets native inputs and Android SMS
autofill instead of a widget in a WebView.

The rate limit is enforced **before** the send, so a locked number costs
nothing in message credit, and again at verification, because nothing forces a
client to call the send endpoint at all.

**Rejected:** loading the widget in a WebView. No backend change, but sign-in
through a WebView is poor on a phone, it breaks SMS autofill, and getting the
token back out is the fiddly part.

**Not done:** moving the website onto the same path. It works, and changing a
live sign-in flow to match an app that has not shipped is risk for its own
sake. Worth revisiting once the app is out — one path is better than two.

**Blocked on:** `MSG91_OTP_TEMPLATE_ID`. Sending server-side needs a
DLT-approved template, so the app's sign-in answers OTP_SENDER_UNCONFIGURED
until the client's DLT registration completes.

---

## 2026-08-22 — Sessions travel as a cookie on web, a bearer token in the app

**Decision:** `POST /v1/auth/msg91/verify` takes `client: browser | native`. A
browser gets an HttpOnly cookie and `sessionToken: null`. A native app gets the
token in the response body and **no cookie**. Every endpoint reads either, with
an explicit `Authorization` header winning over a cookie.

**Why:** the HttpOnly cookie is what stops a script that has gained a foothold
on the website from reading the session and using it elsewhere. A native app
has no such protection to lose, and no dependable cookie jar across app
restarts — the `__Host-` prefix is a browser rule. So the app holds the token
itself, in the Keychain via `expo-secure-store`.

The two are exclusive on purpose. Setting a cookie **and** returning the token
would hand every browser a readable copy of the exact thing the cookie exists
to hide.

**Rejected:** returning the token to everyone and letting each client decide.
That silently weakens the website to make the app simpler, and the weakening is
invisible until someone finds an XSS.

---

## 2026-08-22 — One React Native codebase, Android first

**Decision:** The mobile app is React Native via Expo — **one** codebase in
`app/src/`, shipped to both platforms. Android goes to the Play Store first;
iOS follows once it is live.

`app/android/` and `app/ios/` exist, but they are native build output that
`expo prebuild` generates from `app.json`, plus per-platform store notes. **No
screen, component or API call goes in either.**

**Why Expo:** the API is contract-first, so the app imports the same
`@buybuild/contracts` types the website uses and stops compiling when an
endpoint changes shape. That is what makes a second client affordable.

**Why Android first:** the client asked for it. It is also cheaper ($25 once
versus $99 a year), reviewed in hours rather than days, and it defers Apple's
requirement to implement Sign in with Apple.

**Also:** both store accounts belong to the **client**, not the developer. The
account holder is the publisher, accepts the developer agreement, and receives
anything sold inside the app. See `app/android/README.md`.

**Rejected:** two hand-written apps, one per platform — it would throw away the
reason for choosing React Native.

---

## 2026-08-12 — Hybrid marketplace: sellers price their own goods, BNB prices its own

**Decision:** BNB operates as a marketplace _and_ as a first-party seller. Sellers set the price and delivery charge on their own listings. BNB sets both on its own products, and may vary them by state or district. BNB is modelled as a seller row with `is_first_party = true`, not as a separate concept.

Price and delivery therefore resolve through one shape — `(seller, product, region) → price` — with region optional. A dealer serving one district has one row. BNB selling nationally has one row per region where its price genuinely differs.

**Why:** Client confirmed on 2026-08-12: _"For seller he sets a price for him. For our products we set."_ Two pricing systems would mean two query paths, two admin screens and two sets of bugs. Modelling BNB as seller zero keeps the hot query — "what does this cost me, here?" — a single lookup.

Regional variation on the seller side needs no table at all: prices differ across districts because they are different businesses, which is what a marketplace is.

**Rejected:** A central `region_prices` table keyed by (product, district) covering all listings. 5,000 SKUs × 800 districts is 4M rows nobody maintains, and it is simply wrong for third-party listings where BNB does not set the price.

**Revisit if:** BNB abandons first-party inventory (then the region dimension can be dropped entirely), or first-party grows enough to need its own depot-level pricing rather than region-level.

---

## 2026-08-12 — Referral pays ₹400 per approved listing

**Decision:** The referral code is asked **on the listing form** — when someone goes to post a property or service. Every approved listing quoting a valid code pays the agent 400 points (1 point = ₹1). It does not matter whether the poster is new to the platform or has listed a hundred times before, and there is no cap per person.

Blocked: an agent earning from their own listings. Not blocked: anything else.

**Why:** Client, 2026-08-12, after two rounds of clarification: *"its 400 per listing no matter if its a new user or old user."*

Payment lands on **approval**, never on submission. Paying on submission would let anyone mint ₹400 by posting junk; a human already gates every listing, so moderation is the natural control point. The side effect is that approving is now a spending decision, so the queue shows the ₹400 cost on the card before the click.

Awards are idempotent per listing — a double-clicked Approve, or a re-approval after an edit, cannot pay twice. That is a safety property, not a business rule.

Stored as an append-only ledger; balance is always `sum(points)`, never a stored column. Reversals append a negative entry rather than deleting the original.

**Rejected:** Restricting payment to new users, or capping at one payout per referred person. Both were explored at the client's request and then reversed by them. Worth knowing the cost shape that comes with the current rule: **per-listing payment is unbounded per person** — one prolific referred user posting ten times costs ₹4,000 for a single customer relationship.

**Also rejected:** A `points_balance` column updated in place. Same objection as every other money balance here — no audit trail, silent drift.

**Revisit if:** the acquisition maths stops working. Subscription price and retention are still unknown (see PRD.md open questions). At the 20% conversion target, ₹400 per listing implies ₹2,000 per paying subscriber before accounting for repeat listers, which pushes it higher. A per-person cap and a first-listing-only trigger are both rule changes the ledger already supports — the plumbing for who posted is in place.

---

## 2026-08-04 — React + Vite, not Next.js

**Decision:** Web app is client-rendered React with Vite. Prerendering for crawlers via Prerender.io or `vite-plugin-ssg` on SEO-critical routes.

**Why:** Team decision. Lower complexity, cheaper hosting, more code shared with React Native, no server/client component rules to trip over.

**Rejected:** Next.js. Server rendering would give faster, more reliable indexing and working WhatsApp link previews out of the box. Googlebot does execute JS, so SPAs are indexable — but in a second pass that takes days to weeks, and Bing plus social preview bots largely don't render JS at all.

**Revisit if:** organic traffic underperforms after 3 months of prerendering in place, or link previews become a real acquisition problem. Migration cost grows with listing count — cheapest before 50k listings.

---

## 2026-08-04 — Contact visibility is two-sided

**Decision:** A contact is visible if **either** the viewer holds an active buyer plan (burns quota) **or** the listing owner holds an active lister plan (free to the viewer). Owner side is checked first.

**Why:** Client requirement. Also the better revenue model — provider-side subscriptions are where directory businesses actually make money, since providers pay monthly for their lead pipeline while buyers churn after one hire.

**Rejected:** Viewer-only gating. Simpler, but leaves the higher-value seller subscription unsold.

**Revisit if:** the reveal-quota model proves confusing to users, or the client moves to per-lead pricing.

---

## 2026-08-04 — Multi-seller offer model for materials

**Decision:** `catalog.seller_offers` sits between variant and inventory, keyed per depot. Supports many sellers per SKU.

**Why:** Adding a seller layer later means a schema migration under live orders. Degrades cleanly to single-seller if the client goes that route.

**Rejected:** Single-seller inventory directly on the variant. Simpler now, expensive later.

**Revisit if:** client confirms permanently single-seller (open decision D2), in which case the join can be collapsed.

---

## 2026-08-04 — Modular monolith, single Postgres

**Decision:** One Express deployable, domain modules with hard boundaries, one Postgres with per-domain schemas. A module queries only its own schema; cross-module access goes through service interfaces or events.

**Why:** Microservices would add distributed transactions across cart/inventory/payment, N pipelines, and network hops per request — all before the first paying customer. The boundary rule keeps later extraction mechanical.

**Rejected:** Microservices from day one. Also rejected: a monolith with no internal boundaries, which is what you get by default and can't be split at all.

**Revisit if:** a single module's load profile diverges sharply. `orders` and `fulfilment` extract first.

---

## 2026-08-04 — BIGINT primary keys with UUIDv7 public IDs

**Decision:** Internal PKs are `BIGINT GENERATED ALWAYS AS IDENTITY`. Tables exposed in URLs or API responses carry a separate `public_id UUID` (v7).

**Why:** BIGINT is 8 bytes vs UUID's 16, so joins and indexes are roughly twice as dense — around 100MB of index heap saved at 2M listings. Sequential IDs in URLs would allow enumeration, hence the public ID. v7 not v4 because it's time-ordered, keeping index inserts sequential.

**Rejected:** UUIDv4 everywhere. Simpler, but scatters B-tree inserts and doubles index size.

**Revisit if:** we ever need multi-master writes, where sequential IDs collide.

---

## 2026-08-04 — Money as integer paise

**Decision:** All monetary values are `BIGINT` paise. Discounts in basis points (`INTEGER`). No floats, no `NUMERIC`, no rupees anywhere in the data layer.

**Why:** Float arithmetic is wrong for money in ways that surface as reconciliation failures months later. `NUMERIC` is correct but slow and variable-width. Basis points avoid the same problem for percentages.

**Rejected:** `NUMERIC(12,2)`. Correct, but slower arithmetic in a ledger that will be summed constantly.

**Revisit if:** never. If an agent proposes changing this, the answer is no.

---

## 2026-08-04 — No raw Aadhaar storage

**Decision:** Aadhaar verification goes through DigiLocker or a licensed KYC provider. We persist only a provider reference token, masked last-4, and verification timestamp. Never the full number, never the document image.

**Why:** Storing raw Aadhaar requires an AUA/KUA licence under UIDAI. Aadhaar Act §29 and the DPDP Act 2023 both constrain retention. A folder of uploaded Aadhaar images is a serious breach-liability exposure and the default thing teams accidentally build.

**Rejected:** Direct document upload with manual review. Cheaper, and non-compliant.

**Revisit if:** the client obtains AUA/KUA licensing, which is unlikely at this scale.

---

## 2026-08-04 — Append-only ledger, no balance columns

**Decision:** `billing.ledger_entries` is append-only with double-entry semantics, partitioned monthly. No mutable balance column exists anywhere.

**Why:** When a seller disputes a payout in month nine, the ledger is what answers it. A balance column that drifted has no audit trail and no way to reconstruct the truth.

**Rejected:** A `wallet_balance` column on users, updated in place. Faster to read, impossible to audit.

**Revisit if:** never for correctness. If read performance suffers, add a materialized balance view — derived, not authoritative.

---

## 2026-08-04 — Denormalized `contact_public` on listings and providers

**Decision:** `estate.listings.contact_public` and `directory.providers.contact_public` mirror whether the owner holds an active lister plan. Maintained by subscription webhook plus nightly reconciliation.

**Why:** Without it, a 20-result search page needs 20 subscription lookups — the N+1 that kills marketplace list endpoints.

**Rejected:** Joining `billing.subscriptions` in the search query. Correct, but crosses a module boundary and adds a join to the hottest query in the system.

**Revisit if:** drift between the flag and actual subscription state shows up in reconciliation logs more than rarely.

---

## 2026-08-04 — Apple IAP for iOS subscriptions, Razorpay elsewhere

**Decision:** iOS subscriptions use Apple IAP. Web and Android use Razorpay. Materials orders use Razorpay on all platforms, including iOS. Seller onboarding redirects to the website.

**Why:** Apple mandates IAP for digital subscriptions. Physical goods are explicitly exempt, so materials stay on Razorpay. Moving KYC document upload out of the iOS binary avoids review scrutiny under Apple's data-collection rules.

**Rejected:** Razorpay everywhere. Would fail App Store review.

**Revisit if:** Apple's rules change, or regulatory action in India forces alternative payment options in-app.
