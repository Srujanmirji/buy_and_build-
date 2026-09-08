# Driver PWA — the brief

A web app for **Buy & Build's own delivery staff**. A driver signs in on their phone,
sees the orders waiting to be collected, takes one, drives to the seller, then to the
customer, and records the delivery.

It is a route on the existing website — not a new project, and not a screen in the
Expo buyer app. Read [ARCHITECTURE.md](ARCHITECTURE.md) for why and where.

There is a second surface in this folder: [OPERATIONS.md](OPERATIONS.md), the admin
page where the client watches what the drivers did. Both are needed for the feature to
mean anything — without the second one, a driver can record a perfect delivery and
nobody will ever see it.

| Read in this order | |
|---|---|
| [README.md](README.md) | this file — the brief, the blockers, the phases |
| [ARCHITECTURE.md](ARCHITECTURE.md) | where code goes, session and role, PWA setup, storage |
| [API.md](API.md) | every endpoint, every error code, what the UI does with each |
| [SCREENS.md](SCREENS.md) | the two driver screens, states, copy |
| [OPERATIONS.md](OPERATIONS.md) | the admin Deliveries page |

---

## Why a PWA and not the Android app

Distribution, not technology.

Drivers are staff. Putting a staff Android app on their phones means Play Store
review, or an internal testing track, or WhatsApping an APK and talking someone
through "allow installs from unknown sources" — and repeating that for every update.

A PWA is a link. Send it, they tap **Add to home screen**, it becomes an icon. Ship a
fix and every driver has it on next open. No review, nobody stranded on an old build.

The two things that made this sound app-shaped are both native to the browser:

| Need | What you use | Not |
|---|---|---|
| Take a delivery photo | `<input type="file" accept="image/*" capture="environment">` | A camera library |
| Ring the customer | `<a href="tel:+91…">` | A native module |

**The buyer app stays in Expo.** This decision is about staff tooling only. Do not
port the buyer flows to the web.

---

## What already exists

Everything on the server. Do not rebuild any of it.

| | Status | Where |
|---|---|---|
| `driver` role on users | **Done, in production** | `backend/modules/identity/identity.schema.ts` |
| Order lifecycle `confirmed → dispatched → delivered` | **Done** | `backend/modules/orders/orders.schema.ts` |
| Job list / dispatch / deliver endpoints | **Done** | `backend/modules/delivery/` |
| Six-digit delivery code, OTP-vs-photo proof | **Done** | `delivery.service.ts` |
| Customer sees their own code | **Done** | app + web order screen |
| Phone-OTP sign-in on the website | **Done** | `frontend/src/features/auth/` |
| Route guard by role | **Done** | `frontend/src/app/RequireAuth.tsx` |

## What does not exist

| | Who builds it |
|---|---|
| Every driver screen | **You** |
| PWA manifest + service worker | **You** |
| Photo capture and upload | **You** — see [API.md](API.md#photos--not-built-yet) |
| File storage on the server | **You** — decision made, see [ARCHITECTURE.md](ARCHITECTURE.md#photo-storage) |

---

## Phase 0 is done — 2026-09-08

The three blockers below were fixed before this handoff reached you. They are
left written down because the reasoning still matters, and because the root
cause was one layer deeper than the symptom: `toUserProfile` in `LoginForm`
mapped `buyerRole` — the buyer's *segment* — onto `UserProfile.role`, and threw
the **account** role away. Two different things called "role", and only the
wrong one survived sign-in.

`SessionRole` now covers all four roles, sign-in stores the server's, and
`AuthPage` holds it across onboarding so finishing that step cannot demote
somebody back to buyer. Admins land in the console. **Start at Phase 1.**

One thing deliberately left undone: a driver still lands on `/account`, because
`/driver` does not exist until you build it. `landingFor` in `AuthPage.tsx` has
the comment and the one line to change.

## What was broken, and why it is written down

These are not "nice to fix". The driver PWA cannot work until they are fixed, and two
of them are invisible until you are three hours in wondering why sign-in behaves
strangely. Full detail in [ARCHITECTURE.md](ARCHITECTURE.md#session-and-role).

1. **`SessionRole` cannot represent a driver.** It is `'buyer' | 'admin'`
   (`frontend/src/lib/sessionStore.ts:28`), and `getSession()` returns `null` for
   anything else — so a driver signing in would get *no session at all*.

2. **Sign-in never reads the real role.** `AuthPage.tsx:40` calls
   `setSession(signedInUser)` with no role, which defaults to `'buyer'`. The server
   sends the true role and the browser throws it away. Admin only works today because
   the dev login page passes the role by hand.

3. **Two API schemas still say a role can only be `buyer | agent | admin`** —
   `UserProfile` and `AdminUser` in `openapi.yaml`. Nothing validates responses at
   runtime so it will not throw, but the types lie, drivers show up unlabelled in the
   admin console, and there is no filter to find them.

Fix 1 and 2 before writing a single screen. 3 can ride along.

---

## The order of work

Five phases. Each one ships on its own — do not do this as one giant pull request.

| | | Roughly |
|---|---|---|
| **0** | **The three session fixes above.** Nothing works until these land. Ship as its own PR: it touches auth for *every* user, not just drivers | half a day |
| **1** | **The two driver screens, code path only.** No PWA config, no photos. At the end a driver can complete a real delivery in a browser | 2–3 days |
| **1.5** | **The admin Deliveries page** ([OPERATIONS.md](OPERATIONS.md)). No dependency on Phase 1, different files — a second person can take it in parallel | 1 day |
| **2** | **Make it installable.** Manifest, service worker, `start_url: '/driver'` | half a day |
| **3** | **Storage and photos.** The storage module, upload endpoint, the deletion job, then the confirmation panel's second pass. The only phase touching the backend | 2–3 days |

Phase 3 needs the client to have confirmed the claim window, since that is what the
deletion job counts down from. Everything before it is unblocked.

---

## Already decided — do not reopen these

Reasoning for all three is in the root `DECISIONS.md`, entries dated 2026-09-07.

- **No GPS, no location capture.** The client's question — *did the driver collect and
  deliver?* — is already answered by `dispatched_at`, `delivered_at` and
  `delivery_confirmation`. And the customer's code is stronger evidence than a
  coordinate: GPS proves a phone was somewhere, the code proves the customer was
  standing in front of the driver. See [OPERATIONS.md](OPERATIONS.md#no-gps-read-this-before-anyone-suggests-it).
- **PWA, not the Expo app.** Distribution, not technology.
- **Railway volume, not S3.** No new vendor, and the module boundary keeps it
  reversible.

---

## Scope — what not to do

- **Do not touch the backend before Phase 3.** It is built and verified against
  production data. If it looks like it needs changing, raise it first.
- **No new palette.** Use `DESIGN_SYSTEM.md`. A driver app that looks like a different
  product becomes a support problem.
- **No offline write queueing.** A queued delivery confirmation gets the wrong
  `delivered_at`, and that timestamp starts the seller's payment hold. That is a money
  bug, not a UX nicety.
- **No provider SDK outside the storage module.** That is what keeps R2 a config change
  later instead of a rewrite.

---

## Running it locally

```bash
pnpm install
pnpm --filter backend dev     # API on :4000
pnpm --filter frontend dev    # website on :5173
```

Sign-in needs SMS, which is still blocked on the client's DLT registration. Locally,
set `AUTH_DEV_BYPASS=1` in `backend/.env` — the server refuses to boot with it set in
production, so it cannot leak.

You need a user whose role is `driver`. Against your local database:

```sql
UPDATE identity.users SET role = 'driver' WHERE phone = '+919999999999';
```

**Do not run that against the Railway production database** to test with. Ask before
touching production data at all.

---

## Definition of done

- [ ] A driver signs in on a phone and lands on their job list, not the marketplace
- [ ] Add-to-home-screen works on Android Chrome and shows the right icon and name
- [ ] The app opens on a bad connection (shell cached) and says so honestly
- [ ] Taking a job that another driver just took shows *"Another driver has already
      taken that one"* and removes it from the list — not a generic failure
- [ ] A wrong delivery code keeps the driver on the screen with the field intact
- [ ] "Customer wasn't there" is reachable but harder to reach than the code field
- [ ] Every screen has a loading, empty, error and success state
- [ ] Keyboard focus is visible; tap targets are at least 44px
- [ ] Tests pass: `pnpm test`
- [ ] `pnpm typecheck` clean

## The rules that are not negotiable

- **The server decides everything.** `RequireAuth` hides UI, it does not protect data.
  Every endpoint re-checks the role. Never gate on the client alone.
- **Money is integer paise.** Never a float, never rupees. Format with the existing
  helper, do not write your own.
- **Never trust the phone's clock** for `deliveredAt`. The server stamps it.
