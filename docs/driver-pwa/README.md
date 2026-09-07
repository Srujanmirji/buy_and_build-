# Driver PWA — the brief

A web app for **Buy & Build's own delivery staff**. A driver signs in on their phone,
sees the orders waiting to be collected, takes one, drives to the seller, then to the
customer, and records the delivery.

It is a route on the existing website — not a new project, and not a screen in the
Expo buyer app. Read [ARCHITECTURE.md](ARCHITECTURE.md) for why and where.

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
| Photo capture and upload | **You** — see [API.md](API.md#photos-not-built-yet) |
| File storage on the server | **You** — decision made, see [ARCHITECTURE.md](ARCHITECTURE.md#photo-storage) |

---

## Read these first — three things are broken before you start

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
