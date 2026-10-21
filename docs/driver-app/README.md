# Driver screens in the app — the brief

Screens for **Buy & Build's own delivery staff**, inside the existing Expo app. A
driver signs in on their phone, sees the orders waiting to be collected, takes one,
drives to the seller, then to the customer, and records the delivery.

It is a route group in `app/` — not a new project, not a second app, and no longer a
route on the website. Read [ARCHITECTURE.md](ARCHITECTURE.md) for where the files go.

There is a second surface in this folder: [OPERATIONS.md](OPERATIONS.md), the admin
page where the client watches what the drivers did. That one **is** on the website, and
it is unaffected by this change. Both are needed for the feature to mean anything —
without the second one, a driver can record a perfect delivery and nobody will ever
see it.

| Read in this order | |
|---|---|
| [README.md](README.md) | this file — the brief, the blockers, the phases |
| [ARCHITECTURE.md](ARCHITECTURE.md) | where code goes, session and role, camera, EAS, storage |
| [API.md](API.md) | every endpoint, every error code, what the UI does with each |
| [SCREENS.md](SCREENS.md) | the two driver screens, states, copy |
| [OPERATIONS.md](OPERATIONS.md) | the admin Deliveries page — on the website |

---

## This was a PWA until 2026-09-10

The client changed it to the app. That is his call and it is settled — this section
exists so nobody re-derives the old plan from an old branch, and so the cost is
written down rather than discovered.

**The original argument was distribution, not technology.** A PWA is a link: send it,
the driver taps *Add to home screen*, and every fix reaches them on next open. A
*separate staff Android app* would have meant Play Store review or WhatsApping an APK,
repeated for every update.

**Why that argument mostly does not apply now.** Drivers use the *same* app as buyers,
signed in with a different role. There is no separate staff app to distribute. One
install, one listing.

**What it costs anyway, and you should plan for these:**

| | |
|---|---|
| The app has never been built for distribution | No `eas.json`, version `0.1.0`, never submitted anywhere. Today there is no way to get it onto a driver's phone at all |
| Updates need a round-trip | A web fix was instant. Set up **EAS Update** so JS-only fixes stay instant; native changes still need a new build |
| The camera is a dependency now | `<input type="file" capture>` was free in a browser. In the app it is `expo-image-picker`, a permission prompt, and a usage string in `app.json` |

**What it wins:** no session bug to fix first (see below), a real camera roll and
retake flow, and drivers who already have the app do not install anything twice.

---

## What already exists

Everything on the server. Do not rebuild any of it.

| | Status | Where |
|---|---|---|
| `driver` role on users | **Done, in production** | `apps/api/src/modules/identity/identity.schema.ts` |
| Order lifecycle `confirmed → dispatched → delivered` | **Done** | `apps/api/src/modules/orders/orders.schema.ts` |
| Job list / dispatch / deliver endpoints | **Done** | `apps/api/src/modules/delivery/` |
| Six-digit delivery code, OTP-vs-photo proof | **Done** | `delivery.service.ts` |
| Customer sees their own code | **Done** | app + web order screen |
| Phone-OTP sign-in in the app | **Done** | `apps/mobile/src/app/auth.tsx` |
| Session carrying the real role | **Done** | `apps/mobile/src/lib/sessionContext.tsx` |
| **File storage on the server** | **Done, 2026-09-10** | `apps/api/src/platform/storage/` — **do not build a second one** |

## What does not exist

| | Who builds it |
|---|---|
| Every driver screen, including the first-run one | **You** |
| A role gate in the app, and where a driver lands after sign-in | **You** |
| `/v1/auth/onboarding` accepting a driver | **You** — small, see [API.md](API.md#onboarding-a-driver) |
| Photo capture and upload | **You** — see [API.md](API.md#photos--the-endpoint-is-not-built-the-storage-under-it-is) |
| `eas.json`, EAS Build profiles, EAS Update | **You** |

---

## The session is fine. The route guard is not.

The old plan opened with three session bugs that had to be fixed before a single
screen could be written. All three were in **the website**: `SessionRole` was
`'buyer' | 'admin'`, so `getSession()` returned `null` for a driver and they were
signed out on every page load.

**The app does not have that bug.** `apps/mobile/src/lib/sessionContext.tsx` holds the whole
`SessionUser` from the generated contracts, and `SessionUser.role` already includes
`driver`. A driver signing in today gets a real session with the right role on it.

**It has a different one, and you will hit it in the first hour.**
`redirectFor` in `apps/mobile/src/lib/routeGuard.ts` sends any signed-in account whose
`isOnboarded` is false to `/onboarding`, from every route. Staff accounts are not
onboarded — buyer onboarding asks what you are shopping for, which is not a question a
driver's account exists to answer. **A driver signing in today is sent to
`/onboarding` and stays there** — every attempt to reach `/driver` redirects back, and
the only way out is finishing a buyer questionnaire that means nothing to them.

Verified, not assumed:

```
redirectFor({ isSignedIn: true, isOnboarded: false, route: 'driver' })  →  '/onboarding'
```

**The fix is not to let drivers skip onboarding.** They get their own first-run screen
— `/driver/welcome` — which is also the only moment anybody ever explains the delivery
code to them, and the code is the entire proof model. See
[SCREENS.md](SCREENS.md#screen-0--first-run--driverwelcome-appsrcappdriverwelcometsx)
for the screen and
[ARCHITECTURE.md](ARCHITECTURE.md#gating-the-screens--and-the-one-real-blocker) for the
guard, including the segment gotcha that will otherwise loop you.

Two smaller things, neither blocking:

1. **A driver lands on the marketplace.** `apps/mobile/src/app/auth.tsx:95` does
   `router.replace('/')` for everybody. Branch on the role.
2. **The admin console cannot filter for drivers.** The `role` query on
   `GET /v1/admin/users` is still `'buyer' | 'agent' | 'admin'` in `packages/contracts/openapi.yaml`.
   Harmless until somebody has to find a driver among the accounts — which is exactly
   what onboarding one involves. Widen it and re-run `pnpm gen:contracts`.

---

## The order of work

Four phases now — the PWA phase is gone and Phase 3 lost its biggest piece. Each one
ships on its own; do not do this as one giant pull request.

| | | Roughly |
|---|---|---|
| **1** | **The route guard fix, the first-run screen, then the two driver screens.** No camera, no photos. One small backend change: `/v1/auth/onboarding` has to accept a driver. At the end a driver signs in for the first time and completes a real delivery | 3–4 days |
| **1.5** | **The admin Deliveries page** ([OPERATIONS.md](OPERATIONS.md)). On the website, no dependency on Phase 1, different files — a second person takes it in parallel | 1 day |
| **2** | **Get it onto a phone.** `eas.json`, a development build, then an internal distribution build. EAS Update so JS fixes do not need a new binary | 1 day |
| **3** | **Photos.** `expo-image-picker`, the upload endpoint, the deletion job, then the confirmation panel's second pass | 1–2 days |

**Phase 2 is not optional and it is not last.** Until it is done there is no way to put
this in a driver's hand, and Expo Go is not that — it is a development tool, not
something to hand to staff.

Phase 3 needs the client to confirm **the claim window**, because that is what the
deletion job counts down from. Nobody has confirmed whether photos live 7 days or 30.
Everything else is unblocked.

---

## Already decided — do not reopen these

Reasoning in `docs/architecture/DECISIONS.md`.

- **No GPS, no location capture.** The client's question — *did the driver collect and
  deliver?* — is already answered by `dispatched_at`, `delivered_at` and
  `delivery_confirmation`. The customer's code is stronger evidence than a coordinate:
  GPS proves a phone was somewhere, the code proves the customer was standing in front
  of the driver. The app makes location *easier* to add, which is exactly why this is
  written down again. See [OPERATIONS.md](OPERATIONS.md#no-gps-read-this-before-anyone-suggests-it).
- **The app, not a PWA.** Changed 2026-09-10, above.
- **Railway volume, not S3.** No new vendor, and the module boundary keeps it
  reversible. Already built.

---

## Scope — what not to do

- **Do not build a second storage module.** `apps/api/src/platform/storage/` exists, is
  tested, and is the only place in the codebase that knows where bytes live. The
  seller KYC upload in `apps/api/src/modules/seller/` is a working example of the whole
  pattern — raw body, allowlist, guarded read. Copy its shape.
- **Do not touch the delivery backend before Phase 3.** It is built and verified
  against production data. If it looks like it needs changing, raise it first. The
  onboarding endpoint is the one exception and it is named above.
- **Do not add `driver` to the `buyerRole` enum.** That is the buyer's *segment*, not
  an account role. This codebase has already lost half a day to those two things
  sharing a name.
- **No new palette.** Match the app's existing screens. A driver surface that looks
  like a different product becomes a support problem.
- **No offline write queueing.** A queued delivery confirmation gets the wrong
  `deliveredAt`, and that timestamp starts the seller's payment hold. That is a money
  bug, not a UX nicety. The app makes this *easier* to build than the web did, which
  is why the warning is louder here.
- **Do not port the buyer flows anywhere.** They are fine where they are.

---

## Running it locally

```bash
pnpm install
pnpm --filter backend dev     # API on :4000
pnpm --filter @buybuild/app start
```

Sign-in needs SMS, which is still blocked on the client's DLT registration. Locally,
set `AUTH_DEV_BYPASS=1` in `apps/api/.env` — the server refuses to boot with it set in
production, so it cannot leak.

You need a user whose role is `driver`. Against **your local database**:

```sql
UPDATE identity.users SET role = 'driver' WHERE phone = '+919999999999';
```

**Do not run that against the Railway production database.** Ask before touching
production data at all. There are zero driver accounts in production today, which is
also why nobody has tested any of this end to end.

---

## Definition of done

- [ ] A driver signing in for the first time gets the welcome screen, not buyer
      onboarding, and cannot skip past it
- [ ] After that first time they land on their job list, not the marketplace or the
      welcome screen again
- [ ] The app is installable on a real Android phone through EAS internal distribution —
      not Expo Go
- [ ] An EAS Update reaches an installed build without a new binary
- [ ] Taking a job another driver just took shows *"Another driver has already taken
      that one"* and removes it from the list — not a generic failure
- [ ] A wrong delivery code keeps the driver on the screen with the field intact
- [ ] "Customer wasn't there" is reachable but harder to reach than the code field
- [ ] The camera permission prompt explains itself, and a refusal is handled rather
      than crashing the screen
- [ ] Every screen has a loading, empty, error and success state
- [ ] Tap targets are at least 44pt and the screens survive the largest font setting
- [ ] Tests pass: `pnpm test`
- [ ] `pnpm typecheck` clean

## The rules that are not negotiable

- **The server decides everything.** A role check in the app hides UI, it does not
  protect data. Every endpoint re-checks the role. Never gate on the client alone.
- **Money is integer paise.** Never a float, never rupees. Format with the existing
  helper, do not write your own.
- **Never trust the phone's clock** for `deliveredAt`. The server stamps it. This
  mattered on the web and it matters more here, where a device clock is easier to
  reach.
