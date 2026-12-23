# Android track — the teammate

Buy N Build is **one shared Expo / React Native app**, in `apps/mobile`. Two
people build it at once:

|                    | You (this file)                                                                | App owner ([IOS.md](IOS.md))                                                     |
| ------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Foundations        | Review them; run the Android checks                                            | Theme, shared components, navigation, section tab bars                           |
| Shared screens     | **Materials** and **Services** (14–20)                                         | **Properties** (1–13) and **Account**                                            |
| Platform-only work | Material 3 details, predictive back, edge-to-edge, Play billing and Play Store | Liquid Glass, Apple in-app purchase, Live Activity, App Store                    |
| Backend            | **Cashfree payments and Cashfree payouts**                                     | Account deletion, App Store purchase checks, notifications inbox, push, blocking |

A screen is built **once** and works on both phones. Its owner builds it, and
the other person checks it on their platform before it's marked done.

**Read before any task:**

- [AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md)
- [DESIGN.md](DESIGN.md), for the approved design and decisions
- [DESIGN-AUDIT.md](DESIGN-AUDIT.md), for text styles, icons and the store checklist
- The design canvas (private): https://claude.ai/artifact/LUkeMkarkxY8n6a3XAYDLk
  (ask the owner to share it)

**Legend:** `[ ]` not started · `[~]` part-done (name what's missing) · `[x]` done · `[!]` blocked

**Every task is done only when:**

- `pnpm --filter @buybuild/app typecheck`, `lint` and `test` pass, and `pnpm lint` passes at the root.
- It works in light and dark on an Android phone, and the owner has checked it on iPhone.
- TalkBack reads it, and nothing clips at the largest font size.

## Design is the source of truth

The approved UI/UX is the design canvas plus [DESIGN.md](DESIGN.md). The app must
match it: layout, tokens, copy, states and section tabs.

- **Build from the canvas.** Take every value from DESIGN.md tokens and
  `theme.ts`, never from guesses. Raw hex and one-off sizes in screens are not
  allowed.
- **Design changes go to the design first.** Update the canvas and log the
  change in DESIGN.md, then change the app in the same PR, or the next one,
  linked to it. Code that differs from the design without a DESIGN.md entry is
  a bug.
- **Code-led changes** (something turns out unbuildable or wrong in practice):
  fix the code, then update the canvas and DESIGN.md the same day, so the two
  never drift.
- **Every screen PR** includes a screenshot of the build next to the canvas
  board, in light and dark.

## Motion and UX principles

Shared screens follow the 20 motion and UX rules in
[IOS.md › Motion and UX principles](IOS.md#motion-and-ux-principles). Both
phones use the same table, so it's kept in one place; change it there. Load the
`ux-motion` skill (`/ux-motion`) when building or reviewing anything animated.

What's different on Android:

- **Touch targets (Fitts's law):** 48×48 dp, not 44 pt, even when the icon is
  smaller.
- **Remove animations:** Android's version of Reduce Motion. React Native
  reports it through the same `AccessibilityInfo.isReduceMotionEnabled`, so the
  fallback is a quick fade or no animation, as on iPhone.
- **Back (interruptible motion, fast closing):** predictive back must be able
  to follow the finger and cancel mid-way. Sheets and the photo viewer close
  with the back gesture, faster than they opened.
- **Rubber banding:** Android lists stretch at the edge instead of bouncing.
  Keep the system behaviour; don't copy the iOS bounce.
- **Timing and easing:** use the system's Material transitions where Expo Router
  provides them; custom animations use the same durations as the table.
- **Tools:** the built-in `Animated` API with `useNativeDriver`.
  `react-native-reanimated` and `expo-haptics` are **new dependencies, so ask
  first**.

## Google Play rules that apply to this app

Checked against Google's official pages on 2026-11-19, except where marked.
Before each release, re-check the [Developer Program Policies](https://play.google.com/about/developer-content-policy/),
because Google changes them.

| Rule                          | What it means here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Source                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Account deletion**          | If users can create an account, you must provide an in-app path to delete it and its data, **and** a web link where people can request deletion. Declare both in the Data safety form.                                                                                                                                                                                                                                                                                                                                                        | [Play: account deletion](https://support.google.com/googleplay/android-developer/answer/13327111)            |
| **Data safety form**          | Required for every app on Play, including closed and open tests. It must match every SDK and what the API collects.                                                                                                                                                                                                                                                                                                                                                                                                                           | [Play: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)                 |
| **Privacy policy**            | A link in Play Console and inside the app (Account › Legal).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Developer Program Policies                                                                                   |
| **User-generated content**    | Clear terms of use, an in-app way to report objectionable content, a function to block other users, and robust moderation.                                                                                                                                                                                                                                                                                                                                                                                                                    | [Play: UGC](https://support.google.com/googleplay/android-developer/answer/9876937)                          |
| **Photos permission**         | Apps targeting Android 13+ may request `READ_MEDIA_IMAGES` only if the system photo picker isn't enough. Use the photo picker and request no storage permission.                                                                                                                                                                                                                                                                                                                                                                              | [Play: photo and video permissions](https://support.google.com/googleplay/android-developer/answer/14115180) |
| **Target API level**          | New apps and updates must target **Android 16 (API 36)** or higher. Set it in the EAS / Expo config and re-check before each release.                                                                                                                                                                                                                                                                                                                                                                                                         | [Android: target SDK](https://developer.android.com/google/play/requirements/target-sdk)                     |
| **Payments**                  | Building materials are physical goods, so Cashfree is fine. **Premium is a digital unlock.** Play's Payments policy generally requires Google Play Billing for in-app digital goods, and in India allows an alternative billing system only **alongside** Google Play Billing, through Google's enrolled programme. **Read on 19 Dec 2026** (see DESIGN.md log): Premium cannot be sold through Cashfree alone on Android, and the app may not link out to buy it. The India FAQ details (fee amounts, price parity, promotion) are not read. | [Play: Payments](https://support.google.com/googleplay/android-developer/answer/9858738)                     |
| **Notifications**             | On Android 13+, ask for `POST_NOTIFICATIONS` in context, never at launch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Android docs                                                                                                 |
| **Accessibility and quality** | 48 dp touch targets, TalkBack, font scaling, edge-to-edge, predictive back.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | DESIGN-AUDIT.md                                                                                              |
| **Metadata**                  | Screenshots show real behaviour; no real brand names or unlicensed photos; no misleading claims.                                                                                                                                                                                                                                                                                                                                                                                                                                              | Developer Program Policies                                                                                   |

**Before each release:**

- [ ] Account deletion works in the app, and the web deletion link is live and entered in Play Console.
- [ ] Data safety form matches the build and the API.
- [ ] Targets API 36 or higher.
- [ ] No `READ_MEDIA_IMAGES` or storage permission in the manifest.
- [ ] Premium billing decision recorded in DESIGN.md, and Play Billing used if required.
- [ ] Report, block and terms of use reachable in the app.
- [ ] Closed test done if the account type requires it (see `TASKS-app.md`).

---

## 0. Start — while the owner builds the foundations

- [ ] **0.1 Set up.** Run the app on an Android device or emulator against the API, using `EXPO_PUBLIC_API_BASE_URL` set to your machine's LAN address, not `localhost`.
- [ ] **0.2 Cashfree research.** Read Cashfree's current docs and write down the exact details in [docs/payments/CASHFREE.md](../../docs/payments/CASHFREE.md) (new file):
  - order creation and the payment session
  - webhook signature checks
  - refunds
  - the React Native SDK
  - Payouts: beneficiaries, transfers and webhooks
  - the sandbox keys and the go-live steps
  - Done for the payment gateway (orders, webhooks, refunds, web checkout, sandbox, go-live). The React Native SDK and Payouts are still to read.
- [ ] **0.3 Review the foundations PR** (theme, components, tab bars) on Android: Material 3 behaviour, 48 dp targets and the outline contrast.

## 1. Cashfree payments — replaces Razorpay

Razorpay is used throughout the API today: `apps/api/src/modules/payments`
and about 15 files. Do this before checkout goes live.

- [x] **1.1 One payment provider** inside `modules/payments`, with Cashfree behind it.
  - `POST /v1/orders/{code}/payment` creates a Cashfree order and returns its session ID. The amount always comes from the stored order, in whole paise.
  - Keep the endpoint shapes so the website changes as little as possible. Update `openapi.yaml`, then `pnpm gen:contracts`.
- [x] **1.2 Webhook.**
  - Mark an order paid **only** from Cashfree's webhook, after the signature check.
  - The handler is safe to run twice.
  - The app's redirect is never proof of payment.
- [x] **1.3 Refunds** through Cashfree.
  - Admin-only, full or partial, capped at what was paid. Settled by webhook or reconciler. See `docs/payments/CASHFREE.md`.
- [x] **1.4 Remove Razorpay.**
  - Code, env keys and `.env.example`.
  - Update `AGENTS.md` ("Payments: Razorpay" becomes Cashfree) and add an entry to `docs/architecture/DECISIONS.md`.
  - Tests pass.
- [x] **1.5 Website checkout** works against the new endpoints.

## 2. Cashfree payouts — the first automatic transfers

Today `modules/payouts` only works out what each seller is owed; someone pays
them by hand.

- [ ] **2.1 Seller bank details:** collected and checked with Cashfree's bank verification. The full account number is never shown again.
- [ ] **2.2 Transfers** of the amounts the module already calculates, only after delivery.
  - One unique reference per transfer.
  - Success comes from Cashfree's webhook, after the signature check.
  - Safe to retry.
- [ ] **2.3 Admin approval** of each payout batch before money moves, at least at first.
- [ ] **2.4 Records:** every transfer tied to the orders it pays.

## 3. Materials and Services screens (yours)

All on endpoints that exist today. Every list has four states: loading, empty,
error and filled.

- [ ] **3.1 Materials home** (14): `/v1/catalogue/skus` priced by pincode, categories, the section switch, and the Cart count on the tab.
- [ ] **3.2 Product details** (15): seller offers, a quantity that starts at the minimum, and the price plus GST as an estimate.
- [ ] **3.3 Cart and checkout** (16): one order per seller, delivery slot, then **Cashfree payment** through Cashfree's RN SDK (a **new dependency, ask first**). Wait for the webhook before showing success.
- [ ] **3.4 Orders and tracking** (19): statuses and the 6-digit delivery code, which is never sent in a notification.
- [ ] **3.5 Services home** (17) and **Pro profile** (18): `/providers/search` and `/providers/{code}`.
  - "I'm interested" is anonymous (service and area only).
  - "Show number" uses a reveal.
  - No prices and no booking.

## 4. Android-only

- [ ] **4.1 Material 3 details:**
  - navigation bar with an indicator
  - filter chips 32 dp tall inside a 48 dp touch target
  - modal bottom sheets with a drag handle
  - outlined fields
- [ ] **4.2 Edge-to-edge** with correct system bar colours in light and dark.
- [ ] **4.3 Predictive back:** `android:enableOnBackInvokedCallback="true"`, and test back from every sheet and modal.
- [ ] **4.4 Android permissions:** the photo picker (no storage permission), and notifications on Android 13 and later, asked in context.
- [ ] **4.5 Android tablet:** the navigation rail and the search split view.

## 5. Play Store release

- [ ] **5.1 Play Console account** as an organisation, which needs a D-U-N-S number (see `TASKS-app.md`), plus the package name.
- [~] **5.2 Google Play billing rules for Premium:** researched and recorded in DESIGN.md (19 Dec). Play Billing is required; Cashfree only beside it under the India programme. Left: choose Play Billing only, Cashfree beside it, or no Android purchase. To sell with Play Billing, first remove `com.android.vending.BILLING` from `blockedPermissions` in `app.json`; while it is there the store cannot connect.
- [ ] **5.3 Data safety form** and the account-deletion link that Play requires. Check the rules on Google's pages.
- [ ] **5.4 Device testing:** TalkBack, largest font size and dark mode on a real Android phone.
- [ ] **5.5 Closed test,** then production.

## Working together

- **Branches:** `android/<task>` off the shared mobile branch, one task per PR.
- **Don't edit the owner's section files.** Ask instead. Shared files (`src/lib/*`, `src/features/ui/*`, theme) change through a PR the other person reviews.
- **Log every design decision in DESIGN.md the same day.**
- Shared screens must pass **both** rule lists: Apple in [IOS.md](IOS.md) and Google in [ANDROID.md](ANDROID.md).
