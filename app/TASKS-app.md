# TASKS — Mobile App

One numbered task per session. "Do 2.1" — not "build the app".

**Legend:** `[x]` done · `[~]` part-done, with what is missing named · `[ ]` not started · `[!]` blocked

Read [AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md) first. Every
task ends with `typecheck`, `lint` and `test` passing.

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

- [ ] **1.1** Expo app in `app/`, TypeScript strict, Expo Router. Wire
      `@buybuild/contracts` as a workspace dependency and prove the import
      compiles.
- [ ] **1.2** `src/lib/api.ts` — base URL from config, bearer token attached,
      problem documents parsed. Port the reasoning from the website's
      `src/lib/problem.ts` rather than reinventing it.
- [ ] **1.3** `src/lib/session.ts` — token in `expo-secure-store`, signed-in
      user exposed to the tree, 401 clears and redirects.
- [ ] **1.4** Runs on a physical Android device against the local backend.
      This is the checkpoint: a device on the LAN cannot reach `localhost`.

## 2. Sign in

Everything depends on this, and it proves the bearer-token work end to end.

- [ ] **2.1** Phone entry → OTP → session. Posts `client: "native"`, stores the
      returned token securely.
- [ ] **2.2** Session survives an app restart, and a 401 signs the user out
      cleanly.
- [ ] **2.3** OTP rate limiting is already enforced server-side — three
      attempts, then a one-hour lock. Show that state honestly rather than
      letting the request fail silently.
- [ ] **2.4** Onboarding is compulsory: an account with `isOnboarded: false`
      cannot reach the rest of the app. The website enforces this too.

## 3. Materials → checkout

The most finished part of the backend. One flow proves catalogue, server-side
pricing, GST, delivery fees, orders and payment.

- [ ] **3.1** Catalogue list from `GET /v1/catalogue/skus`.
- [ ] **3.2** Product detail.
- [ ] **3.3** Cart. Quantities respect each SKU's minimum order quantity.
- [ ] **3.4** Checkout. The total shown is the server's, never the app's.
      Delivery is per-pincode and some pincodes are not served at all — handle
      the refusal.
- [ ] **3.5** Razorpay on test keys.

## 4. Account

- [ ] **4.1** Profile.
- [ ] **4.2** Order history.
- [ ] **4.3** Contact reveals: five a month, and re-opening one already
      revealed is free.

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
