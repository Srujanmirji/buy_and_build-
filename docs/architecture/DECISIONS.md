# Decisions

Why things are the way they are. Newest at the top.

Write an entry when you make a choice someone (including the AI, including future you) might reasonably want to undo. This is what stops an AI from helpfully "fixing" something you did on purpose.

---

## 2026-12-15 — Sellers apply with their pincodes and prices, and are live on approval

**Decision:** A materials seller's application now includes the pincodes they deliver to and the
products they sell, each with their price, chosen from our catalogue only (by product id; there is
no way to add a product of their own). The checks are unchanged: identity, PAN and documents, then
our team approves. Approval puts the pincodes and prices live in the same transaction that creates
the seller (`seller/application-listing.ts`, `SellerRepository.review`), so an approved seller
appears in "Sellers near you" and can get enquiries at once. The admin review card shows the
pincodes and exact prices before approving. Bank details are not asked for while materials take
enquiries; the step comes back with ordering (`MATERIALS_ORDERING`).

**Why:** Approval used to create a seller with nothing listed. The pincodes and prices were separate
dashboard pages a new seller had to find, so an approved seller could be invisible to buyers with
no sign of why. With enquiries only, no money moves to sellers, so asking for a bank account now
only made signup longer.

**Details:** The listing is checked when the application is sent (pincodes, whole-paise prices,
every product live in the catalogue) and stored with the application's answers. On approval,
products taken off the catalogue since are left out, and nothing replaces what a seller already
has: approved a second time, or already selling, they keep prices changed since on the dashboard.
Applications sent before this have no listing and are approved as before. Applicants browse the
catalogue through `GET /v1/seller/applications/products` (any signed-in account).

**Rejected:** Letting sellers suggest new products in the form (the catalogue stays ours to
curate); per-seller allowed categories (any approved seller may sell anything we list).

## 2026-12-09 — Payments go through Cashfree, not Razorpay

**Decision:** Cashfree Payment Gateway replaces Razorpay for website (and
later Android) checkout. Razorpay's code, env keys and webhook are gone. The
order columns are now `gateway_order_id` and `gateway_payment_id`, renamed in
place so existing rows keep their values.

**Who decided:** the client.

**How it works:** the API opens a Cashfree order for the stored total and the
browser opens Cashfree's popup with the session id. The order is marked paid
from Cashfree's signed webhook, or when the API itself asks Cashfree for the
order's payments (after the popup closes, and every ten minutes for orders left
pending). Only a payment for the order's exact total marks it paid. Cashfree's
script is loaded from its own host, so no npm package was added. Details and
sources: `docs/payments/CASHFREE.md`.

**Not done yet:** refunds through Cashfree, and Cashfree Payouts to sellers.

**Revisit if:** Cashfree's fees or approval stall, or Android needs a flow the
web script cannot give (Cashfree's React Native SDK is a new dependency).

---

## 2026-11-21 — The app stays React Native; iPhone controls become SwiftUI

**Decision:** No rewrite into Swift and Kotlin. The app stays one Expo / React
Native codebase (the 2026-08-22 entry below still holds), and on iPhone the
controls Apple draws best become real SwiftUI through Expo UI (`@expo/ui`,
IOS.md 3.0): segmented controls, menus, toggles, pickers and glass buttons.
Android keeps its React Native or Material versions.

**Who decided:** the client, in session, after comparing three options: SwiftUI
controls in the React Native app (chosen), a native shell around React Native
screens, and a full native rewrite.

**Why:** a full rewrite would throw away the foundations and screens 1–12,
restart the teammate's Android work in Kotlin, and build every later feature
twice. It would also lose the TypeScript types and money rules shared with the
website (`@buybuild/contracts`, `@buybuild/utils`), so rules like contact gating
would live in three codebases. The tab bar, navigation and sheets are already
Apple's own; the gap was our hand-drawn controls, and SwiftUI closes it.

**Revisit if:** a screen can't be made to feel right in React Native, or an
Apple API we need can't be reached. Then a full native app is worth pricing.

---

## 2026-11-19 — Mobile app redesign: design log lives in apps/mobile/DESIGN.md

**Decision:** The mobile app is being redesigned screen by screen (22 screens, iPhone
and Android, light and dark), designed and approved on a design canvas before any code.
Every design decision, including rejected ones, is logged in
[apps/mobile/DESIGN.md](../../apps/mobile/DESIGN.md). This entry records only the ones
that change product behaviour or carry store risk.

**Who decided:** the client, in session.

- **One bottom bar on every screen: Home · Search · Sell · Saved · Account.** No
  per-section tabs and no "Post" tab: Apple's tab bar guidance says tabs are places
  that don't change, and Android's navigation bar is for "consistent destinations".
- **Account deletion in the app is required** for the App Store (App Review 5.1.1).
  Neither the app nor the API has it today. It blocks submission.
- **On iOS, Premium (number reveals) and BnB Assured must be sold through Apple
  in-app purchase** (App Review 3.1.1). This restates the 2026-08-04 entry below for
  the new screens. Materials orders stay on Razorpay as physical goods (3.1.3(e)).
- **No star ratings on properties**, no invented discounts, no "10 minute delivery":
  the product has none of these, so the design does not claim them.

**What did not change:** contact gating ("Reveal number", number absent until
revealed), "I'm interested" for services, and React Native for the app (only the
Dynamic Island Live Activity is SwiftUI, which Apple requires).

---

## 2026-09-10 — Reversed: driver screens go in the Expo app after all

**Decision:** The two driver screens are built in the existing Expo app under
`apps/mobile/src/app/driver/`, not as a PWA route on the website. **This overturns the
2026-09-07 entry below, which stays for the reasoning.**

**Who decided:** the client, directly.

**Why the original argument mostly does not survive.** It was about distribution, not
technology: a _separate staff app_ would mean Play Store review or WhatsApping an APK
for every update, where a PWA is a link. But drivers use the **same** app as buyers,
signed in with a different role — there is no separate staff app to distribute. One
install, one listing, and staff who already have the app install nothing twice.

**What it costs, written down so nobody is surprised:**

- The app has never been built for distribution at all — no `eas.json`, version
  `0.1.0`, never submitted. Getting it onto a driver's phone is now on the critical
  path and is roughly a day of work that was not in any plan.
- A web fix reached every driver on next open. An app fix needs a store round-trip
  unless EAS Update is set up. Set it up.
- The camera was `<input type="file" capture>` and free. It is now
  `expo-image-picker`, a permission prompt, and a usage string.

**What it wins:** the website's session bug — `SessionRole` being `'buyer' | 'admin'`
— never applied to the app, which carries the server's role through untouched. And the
OS camera gives a capture/review/retake flow that would have been a week to approximate
in a browser.

**What did not change:** no GPS (see below — the app makes location _easier_ to add,
which is why that decision is now restated in three places), the Railway volume for
photos, and the admin Deliveries page, which is a website page either way.

**Undo trigger:** if the Play Store listing stalls and drivers need to work before it
clears, a `/driver` route on the website is still buildable — the API, the screens and
the storage are all surface-independent. Nothing in this reversal burned that bridge.

---

## 2026-09-07 — Driver tooling is a PWA on the website, not a screen in the Android app

> **Superseded on 2026-09-10** by the entry above. Kept for the reasoning, which is
> still the right way to think about staff-tool distribution.

**Decision:** Delivery staff get a web app at `/driver` on the existing website,
installed to the home screen. The buyer app stays in Expo and does not gain a
driver mode.

**Why:** distribution, not technology. Drivers are the platform's own staff.
Putting a staff app on their phones through the Play Store means review for
every update, or an internal testing track, or sideloading APKs and talking
somebody through "allow unknown sources". A PWA is a link: send it once, and
every fix reaches every driver on next open.

The two things that made it sound app-shaped are both native to the browser —
the camera through `<input capture>`, and calling through `tel:` links.

It also inherits what the website already has and the Expo app does not:
phone-OTP sign-in, a role-gated route pattern, response validation against the
generated contracts, and a deployment.

**What would reverse this:** drivers needing background location or true offline
operation. Both are native-only, and neither is needed for recording a delivery.

**Not decided here:** the buyer app. Indian consumers look for a marketplace on
the Play Store, and the Expo app already works. This decision is about staff
tooling alone.

---

## 2026-09-07 — No GPS tracking of drivers. The customer's code is the proof

**Decision:** The platform does not track driver location — not continuously, and
not as a stamp at dispatch and delivery. Proof that a delivery happened is the
six-digit code the customer reads to the driver, plus the photograph when the
customer is absent.

**Why the code is better evidence than a coordinate:** GPS proves a phone was at
a place. A driver could stand outside a gate and tap _delivered_. The delivery
code proves the customer was in front of the driver, because the customer is the
only person who has it — they read it off their own order screen.

**What the client actually asked for**, on being asked directly: to see whether a
driver collected and delivered. That is already recorded — `driver_id`,
`dispatched_at`, `delivered_at`, `delivery_confirmation`. The gap was that
nothing displayed it, which is a screen, not a satellite.

**The exposure avoided:** staff location is personal data under the DPDP Act, and
continuous tracking captures where somebody goes after their shift ends. Not
collecting it is simpler than collecting it lawfully.

**What would reverse this:** a specific, named problem — deliveries being marked
complete that did not happen. Revisit it then, with a reason, and stamp location
at the two taps rather than tracking continuously. Note that a PWA cannot track
in the background at all; that would be a native app.

---

## 2026-09-07 — Delivery photographs go on a Railway volume, not object storage

**Decision:** Photographs are written to a persistent volume on the existing
Railway service, behind a three-function module (`save`, `read`, `remove`) in
`apps/api/src/platform/storage/`. Not S3, not R2, not Supabase, and not a `bytea`
column.

**Why:** no new vendor, no new account, no card, and no decision needed from the
client — who is already holding up the hold period, delivery pricing, the
category list, brands, the commission rate and the first sellers. Photographs
live about a week and are then deleted, so the volume stays a couple of GB and
never grows. And because the session is already on the request, serving a file
through an authenticated Express route is simpler than minting signed URLs.

**The ceilings, accepted knowingly:** one volume attaches to one service, so the
backend cannot run two replicas; deploys stop and start rather than overlapping;
and it is a single disk, so losing it loses the photographs — which are the whole
evidence in a damage claim. The exposure is one week wide.

**What would reverse this:** needing replicas, a CDN, or photographs that outlive
their window. Cloudflare R2 first — around 10GB free and no egress charge, which
matters because the reads are an admin opening photographs during a dispute.
Because the storage module is the only place that knows where bytes live, that
swap is one file and some environment variables.

**Not negotiable:** the deletion job ships with the upload. Without it, "until the
window closes" becomes "forever" — a volume that fills, and photographs of
customers' homes kept longer than anyone was told.

---

## 2026-09-06 — The platform delivers, holds the money, and releases it after 24 hours

**Decision:** Buy & Build runs delivery itself with its own agents. It collects
the customer's payment, holds all of it, and releases the seller's share **and**
its own commission together once the damage window has closed.

The sequence, as the client described it:

1. Customer pays. The whole amount is held — nothing goes anywhere.
2. A delivery agent collects from the seller and delivers to the customer.
3. Delivery is confirmed by an **OTP the customer gives the agent**.
4. The customer has **24 hours from delivery** to report damage.
5. Damage is verified against photographs and the goods are **replaced**.
   There are no returns and no refunds.
6. When the window closes — 2 or 3 days from delivery, not yet fixed — the
   seller is paid and the platform takes its commission.

**Why the clock starts at delivery, not payment:** on a five-day delivery, a
three-day hold measured from payment would release the seller's money before the
customer had the goods. The window would expire before a claim was possible, and
the hold would protect nobody.

**Why commission is released with the seller's share rather than taken up front:**
the client's first version took commission immediately. Releasing both together
means a damage claim during the window is one clean reversal — nothing has left,
so nothing has to be clawed back, including the platform's own commission from
its own account.

**Why photographs at both ends:** the seller photographs the goods after loading;
the delivery agent photographs them after unloading at the customer's. If one
party is unavailable the other uploads, and both sets are kept until the window
closes. **Loading is the seller's responsibility and unloading is the
platform's** — so the two sets of photographs decide _who pays_ for damage, not
merely whether damage occurred. Damage visible at loading comes out of the
seller's held money; damage that appears only after unloading is the platform's
own cost.

**Consequences worth naming:**

- Money passes through the platform's account and is held there. It is a
  liability owed to sellers, never revenue — only the commission is income.
  This rules out splitting the payment at settlement, which cannot be combined
  with holding it.
- Nothing currently marks an order delivered. `orders.status` has `dispatched`,
  `delivered` and `cancelled` as values and **nothing in the codebase writes any
  of them**; only `confirmed` is ever set, by the payment. The hold cannot start
  until that is built.
- Orders cannot be cancelled once placed, so **stock should come down when
  payment succeeds rather than when an order is placed**. An abandoned checkout
  then never touches stock, and no cancellation flow is needed to release it.
- There is no delivery side to this system at all — no delivery role, no
  assignment, no agent screen, no proof-of-delivery record. Note that `agent`
  already means _referral agent_ in `users.role`; a delivery person needs a
  different word or the two become impossible to talk about.

**Superseded:** per-seller delivery charges, built 2026-09-04 and shipped in
`identity.sellers.delivery_fee_paise` / `free_above_paise` with a three-state
control on the seller's screen. The platform now sets delivery, so
`geo.delivery_rates` — per pincode, currently empty — becomes the right home for
it again. The seller columns are left in place until the client explains the new
delivery pricing, rather than being torn out on a half-understood model.

**When the customer cannot give the OTP** (answered 2026-09-06): the agent
delivers according to the customer's instructions and uploads the delivery
photograph, and that photograph is the proof instead. Delivery is still recorded,
so a seller's money is never stranded by an absent customer. After that the
client's position is that watching the goods is the customer's responsibility.

That means **two kinds of delivery confirmation with different evidential
weight**, and the order should record which one happened:

- _OTP given_ — the customer was present and acknowledged receipt.
- _Photograph only_ — the goods were left per instructions and nobody
  acknowledged anything.

A damage claim against the second rests entirely on one photograph taken by the
platform's own agent. Storing which kind of confirmation it was costs one column
and decides those disputes later; not storing it makes them unarguable.

**When the seller is not there to load** (answered 2026-09-06): the platform
charges him for the redelivery, as his negligence. Another deduction against his
held money, alongside damage — the payout ledger's adjustment entry already has
to state a reason, which is what makes a charge like this defensible.

**The OTP is confidential** and is the marker that delivery happened.

**Damage is settled first and blamed afterwards** (answered 2026-09-06): the
replacement is processed immediately so the customer's order is completed, and
who was at fault is worked out later with the party that carried the goods.

That is the right way round for the customer, and it has three consequences for
the money:

- A damage claim must **not** deduct from the seller's held balance at the
  moment it is made. Fault has not been established yet, and money taken from a
  seller who turns out to be blameless is far harder to give back than to never
  take.
- The platform therefore **carries the cost of every replacement up front**,
  including ones it later recovers. That is a working-capital line, not a
  pass-through.
- Recovery is a separate, later, human process, and it has only two possible
  endings. The delivery agents are **the platform's own staff** (confirmed
  2026-09-06 — "the mediator" was loose wording for the delivery person, not an
  outside contractor). So a settled claim resolves either into a deduction from
  the seller, if the loading photographs put it on him, or into a cost the
  platform simply absorbs when its own agent dropped it. There is no third party
  to bill, and the ledger needs those two outcomes plus the pending state in
  between, not three.

The hold's purpose narrows accordingly. It is not what pays for replacements —
those are paid immediately regardless. It is the window in which fault can still
be attributed **before the seller's money leaves**.

**Delivery agents are staff, not a contractor** (confirmed 2026-09-06). They
need accounts in this system, which is where the naming collision bites: `agent`
in `users.role` already means _referral agent_ — the people earning ₹400 per
approved property listing. `users.role` is a Postgres enum of
`buyer | agent | admin`, so a delivery role is a migration and a word that is
not "agent". _Rider_, _driver_ or _delivery partner_; anything but the one
already spent.

**Still open:** the exact number of days, 2 or 3.

---

## 2026-09-06 — The platform owns the product list; sellers only price it

**Decision:** The client — as admin — creates, edits and removes products. A
seller cannot create a product. He picks one that already exists, says how much
stock he holds, and sets his own price.

Buyers browse **category → brand → the sellers in their pincode**. The client's
own example: `CEMENT > Brands > UltraTech > Sellers 1 2 3 4 in the pincode`.

**Why:** a row per seller per product would put the same bag of cement in the
catalogue once per seller, spelled differently each time, and nothing could be
compared. This is already how the code behaves — a seller sending an unknown
product is refused — but it was a design inference before it was a client
instruction, and it is now the latter.

**Consequences:**

- `brand` is free text on the product row today, so nothing stops _UltraTech_,
  _Ultratech_ and _ULTRA TECH_ existing as three brands. If brand is a level
  buyers navigate, it has to become a list the client picks from, as categories
  are. **Not yet agreed with the client.**
- `catalogue.skus.category` is a Postgres enum of eight values. A category tree
  wide enough for this catalogue makes every new category a migration, which is
  the wrong shape for a list the client maintains himself.
- **Nothing writes to `catalogue.skus`.** There is no endpoint, no service and
  no repository — the `catalogue` module is a single schema file. The twelve
  seeded materials were inserted by hand. Until an admin screen exists the
  client cannot add a thirteenth.
- Outside a seller's pincodes his goods are shown as **not deliverable with an
  enquiry option**, rather than hidden. The enquiry is meant to reach a call
  centre — and the support number in the site footer is invented, so an enquiry
  has nowhere to land until a real one exists. The support-ticket system that
  already exists is the honest interim.

**Rejected:** hiding a seller's goods entirely outside his area, which is what
the code does today. The client's version captures demand in pincodes with no
seller yet, which is the information needed to recruit one.

---

## 2026-08-22 — One React Native codebase, Android first

**Decision:** The mobile app is React Native via Expo — **one** codebase in
`apps/mobile/src/`, shipped to both platforms. Android goes to the Play Store first;
iOS follows once it is live.

`apps/mobile/android/` and `apps/mobile/ios/` exist, but they are native build output that
`expo prebuild` generates from `app.json`, plus per-platform store notes. **No
screen, component or API call goes in either.** Native configuration is changed
in `app.json` or through an Expo config plugin — an edit made directly to a
generated file is silently lost the next time anyone prebuilds.

**Why Expo:** the API is contract-first, so the app imports the same
`@buybuild/contracts` types the website uses and stops compiling when an
endpoint changes shape. That is what makes a second client affordable. A
separate Swift app would need Swift types generated from `packages/contracts/openapi.yaml` and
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
`apps/mobile/src/`, shipped to both platforms. Android goes to the Play Store first;
iOS follows once it is live.

`apps/mobile/android/` and `apps/mobile/ios/` exist, but they are native build output that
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
anything sold inside the app. See `apps/mobile/android/README.md`.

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

**Why:** Client, 2026-08-12, after two rounds of clarification: _"its 400 per listing no matter if its a new user or old user."_

Payment lands on **approval**, never on submission. Paying on submission would let anyone mint ₹400 by posting junk; a human already gates every listing, so moderation is the natural control point. The side effect is that approving is now a spending decision, so the queue shows the ₹400 cost on the card before the click.

Awards are idempotent per listing — a double-clicked Approve, or a re-approval after an edit, cannot pay twice. That is a safety property, not a business rule.

Stored as an append-only ledger; balance is always `sum(points)`, never a stored column. Reversals append a negative entry rather than deleting the original.

**Rejected:** Restricting payment to new users, or capping at one payout per referred person. Both were explored at the client's request and then reversed by them. Worth knowing the cost shape that comes with the current rule: **per-listing payment is unbounded per person** — one prolific referred user posting ten times costs ₹4,000 for a single customer relationship.

**Also rejected:** A `points_balance` column updated in place. Same objection as every other money balance here — no audit trail, silent drift.

**Revisit if:** the acquisition maths stops working. Subscription price and retention are still unknown (see docs/product/PRD.md open questions). At the 20% conversion target, ₹400 per listing implies ₹2,000 per paying subscriber before accounting for repeat listers, which pushes it higher. A per-person cap and a first-listing-only trigger are both rule changes the ledger already supports — the plumbing for who posted is in place.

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

## 2026-10-31 — Services marketplace with direct provider payment

The user approved directory/contact reveal, private requests/provider quotes and package booking with niche job lifecycles. Extend the existing trades domain and generated OpenAPI contracts; preserve the React Router website shell and shared design. A seeded relational catalogue replaces the four-category enum while preserving existing provider codes and records.

Providers supply their own prices, coverage and availability. Quote acceptance freezes terms; package totals and capacity are checked transactionally. Customers approve additional repair costs, project milestones and completion. Requests, per-provider conversations, attachments and arrival codes require participant authorization. Job history is append-only.

Service payments remain between customer and provider. Reported/acknowledged payment states are bookkeeping acknowledgements. They do not charge through BuyNBuild, create a settlement, guarantee protection or alter materials/subscription payment processing.

Reference research is documented in replica/services-recon.md. Generic service categories were seeded; competitor providers, prices, private APIs, proprietary assets and inventory were not imported. Android runtime parity was not verified.

## 2026-11-01 — Expert consultations within the services domain

User approved adding Go BuildMart services/expert functionality while preserving
existing BuyNBuild services and design. Keep professional profiles/portfolio,
private provider enquiries and consultation messages/meeting links in trades.
Expert appointments reuse capacity-protected offerings, slots and service jobs,
with an explicit consultation niche. Remote sessions require no physical address
or arrival code. Site visits require an address and covered pincode.

Reuse existing identity/onboarding and contact entitlements. Experts cannot grant
themselves verification. All work payments remain direct to provider. For video,
providers share a participant-only HTTPS meeting room; no new video vendor, native
media service or platform payment collection was introduced. Requests/quotes and
physical service jobs remain available. Public reference data/assets are archived
outside the application and are not imported as BuyNBuild inventory.

React Router wraps default route exports with route props. Shared views receiving
custom props must be imported by named export: the admin services wrapper uses the
named ServiceWorkspacePage so its admin mode survives production route transforms.

## 2026-12-09 — StoreKit 2 waits until a subscription is sold

**Decision:** Nobody can buy a subscription today, on any platform, so the iOS app does not get StoreKit yet. StoreKit 2 purchases, with the API verifying each transaction before it grants premium, ship in the same change that first lets anyone buy a subscription. Until then, the iOS app shows no premium price, no upgrade button and no link to a page that sells one. The 2026-08-04 decision still stands: when subscriptions do go on sale, iOS sells them through Apple and the web and Android through Razorpay.

**Why:** The premium module only serves the current price and a price-change notice. It has no purchase route, and the mobile app never calls it. Contact reveals use the free monthly allowance. App Review Guideline 3.1.1 (checked 9 Dec 2026, page last updated 16 Oct 2026) requires in-app purchase to unlock features such as subscriptions. Outside the US storefront it also forbids buttons, links or other calls to action that lead to another way to pay. Neither rule applies while there is nothing to buy. The materials cart stays on Razorpay under 3.1.3(e): physical goods must use a payment method other than in-app purchase.

**Rejected:** Building StoreKit 2 now. That is large work across the app and the API for a product nobody can buy even on the web, and it needs App Store Connect setup (subscription products and the server notification URL) that would sit unused.

**Revisit if:** any premium purchase path is planned on any platform, or the iOS app is about to show a premium price or upgrade prompt.

## 2026-12-09 — Refunds are admin-only and capped in the database

**Decision:** Refunds go through Cashfree's refund API, started only by an admin from the ledger, full or partial, with a reason in the audit log. Each refund is a row in `orders.refunds`, written before Cashfree is called, under a row lock on the order, so pending plus succeeded refunds can never exceed what was paid. An unclear answer from Cashfree (409, 5xx, timeout) leaves the refund pending; the signed webhook or the 10-minute reconciler settles it, once.

**Why:** Money going out needs the same guarantees as money coming in: one source of truth, no double refunds on a retry or a double click, and no state taken from anything but Cashfree.

**Rejected:** Buyer self-serve refunds and automatic refunds on cancel (no policy agreed yet). Trusting the create response alone (it is often PENDING). Counting the cap in application code without a lock (two admins could each refund the full amount).

**Revisit if:** buyers need to request refunds themselves, or cancellations should refund automatically. Seller payouts net out refunds since 10 Dec (see below).

## 2026-12-10 — A refund is shared pro rata between seller and platform

**Decision:** When a refund on a seller's order succeeds, the seller gives back the same fraction of their share as the refund is of the order, and the platform gives back the same fraction of its commission. It is written as a negative `refund` entry in `payouts.ledger_entries`, in the transaction that settles the refund, one entry per refund (a unique index on `refund_id`). The share is worked out over everything refunded on the order so far and only the change is written, so partial refunds add up exactly and a full refund brings the order to zero for the seller; rounding goes the seller's way until then. Balances and the due list are net of refunds, and a fully refunded order leaves the due list. A refund after the seller was paid takes "owed now" below zero, which the payouts screen shows as money owed back. An order refunded in full before delivery is cancelled.

**Why:** Refunded orders were still listed as owed to the seller, so the platform could pay twice. Pro rata is the usual marketplace rule, chosen by the owner on 10 Dec. Cancelling matters because nobody delivers an order that is not paid, so it would otherwise stay open for ever and block both accounts from being deleted.

**Rejected:** The seller paying the whole refund while the platform keeps its full commission. Writing each refund's share without looking at earlier ones (partial refunds would drift by a paisa from the total). Excluding refunded orders from the due list without a ledger entry (the seller's balance and the deletion check would still be wrong).

**Revisit if:** the platform's own stock needs refund accounting, stock should go back on sale when an order is cancelled, or Cashfree Payouts starts sending money automatically.

## 2026-12-14 — Materials take enquiries, not orders, and show price ranges

> Amended 2027-01-01: repeats are allowed after 7 days, and the daily limit counts shops per send.

**Decision:** Ordering materials is switched off for now; buyers send an enquiry instead. A signed-in buyer picks up to five sellers near their pincode who sell the product (or enquires from one seller's card or page), and each seller gets the buyer's name and phone with the product, quantity and message, in `orders.material_enquiries`, one row per seller. The buyer's details are read from the account, never copied, and the row goes when the account is deleted. Once per buyer, seller and product; 20 seller enquiries a day per buyer. Buyers see a price range, never an exact price: lowest to highest across the sellers who reach them, or 5% either side of a lone seller's price, rounded outwards (`orders/price-range.ts`), with GST like every other materials price a buyer sees, worked out on the server so web and app agree. A "Sellers near you" list and a page per seller show what each sells, as ranges. Sellers still only price products from the platform's catalogue. The checkout code stays, hidden, so delivery can come back.

**Why:** Chosen by the owner on 14 Dec: start with enquiries while delivery is not ready, and do not quote one seller's exact figure as a promise. Sign-in first so sellers only receive verified numbers.

**Rejected:** Enquiries going to the platform team first (slower, and the seller is the one who can answer). Showing the seller's phone to the buyer (needs the locked/unlocked contact rules and makes the seller's number public). Removing exact prices from the public catalogue API now: the current app reads them for checkout, so they stay until the app no longer needs them — the website and app show only ranges.

**Revisit if:** delivery is switched back on, the exact prices should leave the public API (once no app build reads them), or sellers complain of enquiry spam.

## 2026-12-15 — Free at launch: prices shown, nothing charged

**Decision:** At launch nothing is charged. The client's words on 15 Dec: "Will deploy all costings and make it free untill people are habitual". The Premium price is still the one the admin sets. It is shown on a new `/premium` page as "₹N a month" beside "Free during launch — nothing to pay"; every Premium link goes there; the homepage banner shows no price. The stored free-months setting is not shown, because the launch offer has no end date. The number of owner phone numbers each account may reveal a month is now an admin setting, `premium.settings.free_monthly_reveals` (1–1000, 5 until changed), read by the reveals service through `PremiumService`. Lowering it mid-month leaves the account at zero and takes nothing back, and re-opening a number already revealed stays free. `freeMonthlyReveals` was optional in the contracts for the first release, so a website deployed ahead of the API kept working; it is required now that the API sending it is live. Copy that promised paid plans, renewals or reveal credits was removed (Terms section 6, the "Seller Packages" and "Premium Homes" menu items, a help article, the agent form's "Subscribed Buyers"). BnB Assured stays "Coming soon": none of what it offers is built, so it cannot be free either.

**Why:** Chosen by the client on 15 Dec, along with launching with compare and connect, not orders. The owner chose admin-set prices shown as free over showing no prices, and an admin-set reveal limit over unlimited reveals: the limit can be raised without a deploy, and it still slows down anyone collecting owners' numbers.

**Rejected:** Unlimited reveals during launch (anyone could collect every owner's number). Showing "3 months free" from the stored setting (a promise with an end date nobody has set). Keeping the reveal limit in code (changing it needed a deploy). Reading `premium.settings` from the reveals repository (a cross-schema read; it goes through the premium service instead).

**Revisit if:** the client decides to start charging. That needs a subscription table, Cashfree Subscriptions on web and Android, App Store subscriptions on iPhone, and the Terms rewritten for renewals and cancellation, all before any price is charged.

---

## 2026-12-19 — Cashfree Subscriptions built dark, behind a charging switch

**Decision:** Paid membership for viewers is built on Cashfree Subscriptions (web only): the `billing` module, `/v1/membership`, the `SUBSCRIPTION_*` events on the existing signed webhook, and a larger monthly reveal allowance for members (`premium.settings.member_monthly_reveals`, 50 until changed). It cannot be bought until an admin ticks "Charge for membership" (`premium.settings.is_billing_enabled`, off by default). Until then `/premium` still says "Free during launch" and the API answers 409 `BILLING_UNAVAILABLE`. Subscription state is written only from a server-side lookup at Cashfree; a webhook just names which subscription to look up. A live membership blocks account deletion until cancelled.

**Why:** DECISIONS 15 Dec said charging needs Cashfree Subscriptions and a subscription table before any price is charged. Building it behind a switch lets it be tested in the sandbox now and turned on in one tick when the client decides. `is_enabled` could not be that switch: it shows the price, and launch shows the price while charging nothing.

**Rejected:** Reusing `is_enabled` as the switch (a price shown at launch would have become purchasable). Trusting the webhook body or the checkout redirect for status (a forged or reordered message would grant or revoke membership). Our own payment history table (Cashfree's dashboard has it, and the unconfirmed webhook payload shape is then not a dependency). The owner/lister plan and `contact_public` (separate decision, TASKS 5.9). Android and iPhone purchase (iPhone must use Apple IAP; the 9 Dec entry stands).

**Revisit if:** the sandbox run shows a different amount unit, cancel call or webhook signature than docs/payments/CASHFREE.md assumes, or the client wants the owner plan.

---

## 2026-12-19 — Owner plan: free reveals for the people who ask, no `contact_public` yet

**Decision:** An owner (listing or business) can buy an owner plan on the same Cashfree Subscriptions machinery (`billing.subscriptions.plan = 'owner'`, own price and own switch `premium.settings.is_owner_billing_enabled`, off at launch). While the owner's plan is live, anyone who asks for their number gets it without spending one of their monthly reveals (`contact_reveals.is_free`, not counted). The number still comes only from the authenticated reveal; it is never in a listing or provider response.

**Why:** DECISIONS 4 Aug ("Contact visibility is two-sided") wants the owner side to unlock a contact, owner first. Doing it as a free reveal keeps the contact-gating rule untouched.

**Rejected:** The `contact_public` column from 4 Aug and putting the phone in public responses. The benefit is only read at reveal time, one lookup per reveal, so the denormalisation buys nothing yet and would move a phone number into list responses and CDN caches.

**Revisit if:** a "free to contact" badge goes on list rows. Then batch-read `entitledAmong(ownerIds, 'owner')`, or add `contact_public` as the 4 Aug entry describes.

---

## 2026-12-19 — Premium on Android goes through Google Play Billing; Cashfree only beside it, in India

**Decision:** Premium (membership and the owner plan) is not sold through Cashfree alone inside the Android app, and the app does not link out to the web checkout to buy it. Google Play's Payments policy requires Play's billing system for in-app access to features and subscriptions. India has a programme that allows an alternative billing system alongside Play's. Materials orders are physical goods and keep Cashfree. Which route to build is not chosen yet.

**Why:** Read on Google's pages (Payments policy; India billing changes) on 19 Dec 2026. Selling through Cashfree alone risks the app being removed from Play.

**Rejected:** Cashfree only on Android, and an in-app button that opens the web checkout.

**Revisit if:** the client picks a route (Play Billing only, Cashfree beside it under the India programme, or no purchase in the app), or Google changes the policy. The India route needs a Play Console organisation account, enrolment, PCI DSS certification, the alternative billing APIs, 24-hour reporting and the service fee. The fee, price-parity and promotion rules were not read.

## 2026-12-19 — Google Play Billing for Premium on Android: backend first, Play sets the Android price

**Decision:** The client chose Play Billing only for Premium in the Android app. The backend verifies a Google Play purchase token with Google (`purchases.subscriptionsv2.get`) and records it in the same `billing.subscriptions` table (`gateway = 'play'`, the token as `gateway_subscription_id`), so entitlement, the free-reveal allowance, the deletion blocker and the reconciler work unchanged. Google's Pub/Sub push only names a token; Google is asked what it means. A purchase counts only when its product matches the plan and the account id the app set at purchase is the member's own, so a leaked token cannot be claimed. A Play subscription is cancelled in Google Play, not through us. No dependency: the service-account token and the push check use `node:crypto` and `fetch`. Built dark: nothing happens until the Play env vars are set and a plan is switched on.

**Why:** Google requires Play Billing for in-app subscriptions (entry above). Reusing the one writer keeps a webhook, a repeat or a reorder harmless, which is the rule that matters for money.

**Price:** Play Console sets the Android price; the admin price applies to the web (Cashfree). The price stored on the row is Google's recurring price in paise, rupees only.

**Not done:** the mobile purchase flow and Premium screen (a Play Billing client library is a new dependency to ask about, and the screen's design is waiting on the Google Pro hand-over). Everything in Play Console and Google Cloud is a step for the owner. Details not confirmed in Google's docs are listed in docs/payments/GOOGLE_PLAY.md.

**Revisit if:** Cashfree is also to be sold beside Play in India (the alternative billing programme), or Google changes the API.

## 2026-12-19 — Apple in-app purchase for Premium on iOS: backend first, same writer as Play

**Decision:** The backend verifies an App Store subscription by asking Apple's App Store Server API (`GET /inApps/v1/subscriptions/{id}`, sandbox as fallback) and records it in the same `billing.subscriptions` table (`gateway = 'apple'`, original transaction id as the id). Play and Apple now share one verify path (`store-adapters.ts`). Notifications V2 are only a pointer, as with Play. No new dependency (`node:crypto`, `fetch`). Apple's signatures are not chain-checked: we act only on what Apple returns to our own authenticated call.

**Why:** App Review 3.1.1 requires Apple IAP for Premium on iOS; the one writer keeps repeats and reorders harmless.

**Price:** App Store Connect sets the iOS price; the admin price applies to the web. The stored price is Apple's, in paise, rupees only.

**Not done:** the StoreKit 2 purchase flow, Restore button and Premium screen (an IAP library is a new dependency to ask about; design waits on the Google Pro hand-over); everything in Apple Developer / App Store Connect; any run against real Apple (`docs/payments/APPLE_IAP.md`, UNVERIFIED list).

**Revisit if:** sandbox purchases must not grant membership on the live server, or notifications are ever acted on directly (then verify the JWS chain).


---

## 2026-12-29 — The website signs in with server-sent codes, as the app does

**Decision:** the website asks `POST /v1/auth/otp/send` for a code and checks it
with `phone` + `code`, like the mobile app. It no longer loads MSG91's browser
widget.

**Why:** one path instead of two, with the same limits on both.

**Kept:** `/v1/auth/otp/request` and the `accessToken` form stay, for pages
opened before the change and for a rollback.

---

## 2026-12-29 — Staff rights last a shorter time than the sign-in

**Decision:** a session carries staff rights for 12 hours from sign-in, and money and role
changes need a sign-in from the last 30 minutes. Both are read from the session's `created_at`,
so there is no new column. Past 12 hours the account is still signed in as an ordinary
customer; only a staff route revokes the session. The website also ends a staff session after
30 idle minutes in the admin area. Anyone can sign out their other devices.

**Why:** a 30-day sign-in suits customers and is longer than staff work needs.

**Why not a shorter session for staff:** the phone app would sign staff out of their ordinary
account too.

---

## 2027-01-01 — Ordering is opened from the admin panel

**Decision:** the head admin opens or closes ordering in Admin → Online ordering
(`orders.ordering_settings`, closed to start with). While it is closed, buyers see no cart,
checkout or delivery on the website and send enquiries, as before. Opening it shows all three to
everyone from their next page load. It can be opened only when Cashfree is set up, because an unpaid order is never
sent out.

**Why:** the owner decides when deliveries start, without a deploy. `MATERIALS_ORDERING` and
`VITE_MATERIALS_ORDERING` needed both, and could disagree. They still open ordering in development
and tests; the live server ignores the first.

**How it stays right:** placing and paying for an order reads the setting from the database each
time. The shelves can show the old rule for up to about 90 seconds: each server reads the setting
every 30 seconds, and a cached page lives for 60. A payment started before ordering closes can
still finish for up to 30 minutes.

**Shops with no commission rate:** they are live while ordering is closed and hidden once it opens,
in the app too. The switch names them before it is turned on.

**Orders already placed:** buyers and shops who have any keep their links to them while ordering is
closed. A buyer whose connection dropped while ordering gets that order back when they try again. An
unpaid order can be cancelled but not paid for, and the website says so; one already paid still says
it is paid. The orders page reads the switch again each time it is opened or its tab is shown.

**Considered:** a cart for everyone that said "Delivery coming soon" and sent its lines as
enquiries. The owner chose to hide the cart until ordering opens.

**Not covered:** the mobile app has its own build-time switch and still takes enquiries only.

---

## 2027-01-01 — A buyer sends a list of materials as one enquiry

**Decision:** while ordering is off, a buyer can collect up to 20 products and ask up to five
sellers at once (`POST /v1/materials/enquiry-lists`). Each seller is sent the products it sells,
one row per product, and one alert. This amends the 2026-12-14 entry:

- The same product may be asked of the same seller again after 7 days, general enquiries
  included, on both routes. The unique rule on `orders.material_enquiries` is dropped
  (migration 0120).
- The daily limit is 20 shop contacts in 24 hours, a shop counting once for each send, and
  200 product rows in the same time.
- A send is the rows sharing the buyer and `created_at`. The seller's page, its counts, the
  staff count and marking as called all go by send; the buyer's own list stays one item per product.
- A list answers 201 once it is well formed, even when nothing new was sent, so sending again
  after a lost answer is safe; only the daily limit refuses it (409). A seller who cannot take
  it is left out and named by id only.

**Why:** a builder needs cement, steel and sand together, and one form for each used up the day's
limit. A seller makes one phone call for one list.

**Rejected:** a table for the send (the shared time already marks it). Refusing the whole list
because one seller cannot take it (the buyer cannot tell which to untick).

**Rollback:** redeploy the previous version and leave the migration in place. It refuses every
repeat again, counts products towards the limit and marks one row at a time, and a buyer's own
list may stop before its oldest items. Never add the unique rule back: repeats already stored would make that migration fail.

**Revisit if:** sellers complain of repeat enquiries, or 20 products is too few.
