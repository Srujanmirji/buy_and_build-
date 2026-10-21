# TASKS — Mobile App

One numbered task per session. "Do 2.1" — not "build the app".

**Legend:** `[x]` done · `[~]` part-done, with what is missing named · `[ ]` not started · `[!]` blocked

Read [AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md) first. Every
task ends with `typecheck`, `lint` and `test` passing. Tests run on Node's own
runner, which strips the types itself — no test framework, because none is
needed for pure functions. Rendering a screen in a test is a separate decision
and has not been made.

---

## Not waiting on code

Start these now — they have lead times measured in days and nothing in this
file can ship without them.

- [ ] **Google Play Console account.** One-time $25. Register as an
      **organisation**, not an individual: individual accounts must run a
      closed test with 12 testers for 14 continuous days before publishing
      publicly. An organisation account needs a **D-U-N-S number**, which is
      free but takes days to issue — apply alongside the GST registration.
      _Verify the current rules on the Play Console signup page; Google
      changes them._
- [ ] **App identity.** Package name (`in.buynbuild.app` or similar — it is
      permanent and cannot be changed after publishing), app icon, splash
      screen, store listing copy and screenshots.
- [!] **DLT sender registration** — blocks real OTP SMS. Same blocker as web.
- [!] **Razorpay merchant KYC** — blocks taking real money. Same blocker as web.

---

## 1. Scaffold

- [x] **1.1** Expo SDK 57, TypeScript strict, Expo Router.
      `@buybuild/contracts` imports and compiles; the Android bundle builds.
- [x] **1.2** `src/lib/api.ts` — base URL from config, bearer token attached,
      problem documents parsed, 401 clears the session.
- [x] **1.3** `src/lib/session.ts` — token in `expo-secure-store`. Signing in
      and exposing the user to the tree is task 2.1.
- [~] **1.4** Runs on a physical Android device against the local backend.
      This is the checkpoint: a device on the LAN cannot reach `localhost`.
      _Still not done — nothing has rendered on a screen._ What has been done
      is the half that needs no device: the backend was run locally against
      the real database and every endpoint the app calls was exercised by
      hand — catalogue, dev sign-in, onboarding with exactly the four fields
      the app sends, placing an order, and the below-minimum refusal. Two
      bugs came out of it that no amount of typechecking would have found:
      catalogue images (see below) and an empty `geo.delivery_rates`.

## 2. Sign in

Everything depends on this, and it proves the bearer-token work end to end.

- [x] **2.1** Phone entry → OTP → session. Posts `client: "native"`, stores the
      returned token securely.
- [x] **2.2** Session survives an app restart, and a 401 signs the user out
      cleanly. The restart half already worked; the 401 half did not — the
      token was deleted inside `apiRequest` while the provider kept showing a
      signed-in person, so every screen looked fine and every request failed.
      Clearing the token now tells the provider, wherever it starts. Signing
      out also revokes server-side against `/v1/auth/logout`; it previously
      only forgot the token locally, which is the bug the website shipped
      with. The home screen shows who is signed in and reaches `/auth` —
      without that, sign-in was unreachable and none of this was observable.
- [x] **2.3** OTP rate limiting is already enforced server-side — three
      attempts, then a one-hour lock. The sign-in screen reads the
      `allowed: false` answer and says how many minutes are left, rather than
      letting the request look like a failure. Done with 2.1.
- [x] **2.4** Onboarding is compulsory: an account with `isOnboarded: false`
      cannot reach the rest of the app. The decision lives in
      `lib/routeGuard.ts` as a plain function, so it is tested without a
      renderer, a device or a server; `_layout.tsx` holds only the current
      route and the redirect, above the Stack, so routes that do not exist yet
      are covered too. Two ways off the wizard — finish it, or sign out — so
      it redirects rather than traps.
      Four answers, not the website's five steps: name, what you are here for,
      city and pincode. Delivery speed, categories, GST and WhatsApp are all
      optional on the endpoint, and asking for them before anyone has seen a
      price is how a sign-up gets abandoned.
      _A client-side gate shapes the journey; it does not secure anything._

## 3. Materials → checkout

The most finished part of the backend. One flow proves catalogue, server-side
pricing, GST, delivery fees, orders and payment.

- [x] **3.1** Catalogue list from `GET /v1/catalogue/skus`. The scaffold's
      proof-of-life is now the real list: brand, specification, price per
      unit, minimum order quantity, delivery time and stock, grouped by
      category with in-stock rows first. Prices are the rows checkout bills
      from, so the shelf cannot disagree with the invoice.
      Rows are deliberately not pressable until 3.2 gives them somewhere to
      go. No search or filters: the endpoint takes none, the catalogue is
      twelve SKUs, and by the time it needs them they belong on the server.
      `@buybuild/utils/formatters` (was `lib/money.ts`) formats paise by hand rather than through
      `Intl.NumberFormat('en-IN')` — an engine without the locale data groups
      the western way instead of failing, and ₹1,000,000 where the price is
      ₹10,00,000 is the worst kind of bug to hear about from a customer.
- [x] **3.2** Product detail at `/material/<id>`, reading the same catalogue
      query the list does rather than an endpoint of its own — one request,
      one cache, no second copy of a price. The website shipped the opposite
      and a repriced product showed one number on the shelf, another on its
      page and a third at checkout.
      It says **plus GST** and names the rate, because the server adds it per
      line on top of `pricePaise`; the list now says `+ GST` for the same
      reason. A shelf price that stays silent about it is a surprise at
      checkout.
      No Add to cart — that is 3.3, and a button that does nothing is worse
      than no button.
- [x] **3.3** Cart. Quantities respect each SKU's minimum order quantity:
      adding starts *at* the minimum rather than at one, and stepping below it
      removes the line rather than parking the customer on a number the server
      will refuse. The screen says so before it happens.
      A line holds a SKU id and a quantity and nothing else — no price, no
      name — so prices are read from the catalogue at render and a repriced
      product cannot sit in a basket at yesterday's number. It is also exactly
      what the order request carries.
      The total is worked out the way the server works it out, rounded per
      line because the rate differs per line, and tested against the same
      arithmetic. Checkout still shows the server's number; delivery is not
      shown at all, because it needs a pincode.
      _In memory only: the cart survives moving between screens, not closing
      the app. Persisting it means another storage dependency, and the
      Keychain is for secrets rather than shopping._
- [ ] **3.4** Checkout. The total shown is the server's, never the app's.
      Delivery is per-pincode and some pincodes are not served at all — handle
      the refusal.
- [ ] **3.5** Razorpay on test keys.

## Found by running it, not by reading it

- [x] **Catalogue images are site-relative.** All twelve SKUs store paths like
      `/ultratech_cement_studio.jpg`, which resolve against the website's
      origin and mean nothing on a phone — every image in the app would have
      been a broken one. `lib/images.ts` resolves them against an asset origin
      and returns nothing when there is none, because a placeholder beats a
      broken image. The real fix is absolute URLs in the database, once
      somebody decides where images are hosted and which domain is real.

- [ ] **`geo.delivery_rates` is empty.** The code enforces per-pincode fees,
      free-above thresholds and serviceability — and there is not one row in
      the table, so every order in India is still the flat ₹250 default and
      `PINCODE_NOT_SERVICEABLE` cannot happen to anybody. The app handles the
      refusal; nothing can currently produce it. Someone has to enter the
      real delivery areas. There is also no backend test covering that path.

## 4. Account

- [ ] **4.1** Profile.
- [ ] **4.2** Order history.
- [ ] **4.3** Contact reveals: five a month, and re-opening one already
      revealed is free.

## 5b. Listing something, from the app

Not in the original plan, which was buyer-first. Added because nothing was
stopping it: both endpoints take plain text, both are `requireUser` only, and
the app already holds a bearer token.

- [x] **5b.1** Post a property. The same endpoint the website posts to, with
      the same consequence — live the moment it is accepted, reviewed after —
      and the screen says that rather than implying a queue that does not
      exist. `relationship` is not pre-selected: who may sell a property is a
      legal question, not a form convenience.
      No photographs, because the listing schema has no image fields on either
      surface. An agent's code is optional and pays on review, not on posting.
- [x] **5b.2** List a business. One per person per trade; a second comes back
      as `PROVIDER_ALREADY_LISTED` naming the one that already exists, and the
      screen shows the server's words. Being listed is not being verified, and
      the form says so — `isVerified`, the rating and the listing code are the
      server's and nothing sent from here can touch them.
- [ ] **5b.3** What you have already listed. `GET /v1/listings` and
      `GET /v1/providers/mine` both exist and neither is read by the app, so a
      poster cannot see their own listing, or the reviewer's note when one is
      taken down.

_Both verified against the running backend with the exact payloads these
screens send: the property came back `published` and appeared first in the
public search; the duplicate trade was refused._

**Unresolved, and bigger than the app:** posting is gated on nothing but a
verified phone number. An approved seller application grants no more than an
unapproved one — see the root TASKS.md, "Decide what seller approval grants".
These screens are a second front door onto that, not a new hole.

## 5. Browse

- [ ] **5.1** Properties list and detail.
- [ ] **5.2** Services list and provider detail.
- [ ] **5.3** Contact reveal from both.

## 6. Release

- [ ] **6.1** EAS build profiles: development, preview, production.
- [ ] **6.2** Crash reporting.
- [ ] **6.3** Internal testing track in the Play Console.
- [ ] **6.4** Production release. Needs DLT and Razorpay KYC first.

---

## iOS

Not started, deliberately. See [ios/README.md](ios/README.md).

One thing to know now rather than later: **App Store rules require Apple
Sign-In** wherever a third-party or phone-based sign-in is offered. The Play
Store has no such rule, which is why Android first also means that decision
stays parked. It comes back before iOS submission, not before.
