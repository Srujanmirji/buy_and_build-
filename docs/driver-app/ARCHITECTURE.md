# Driver screens in the app — architecture

## Where the code goes

Inside the existing Expo app (`app/`). Not a new package, not a new repo, not a second
binary on the driver's phone.

```
apps/mobile/src/app/driver/
├── index.tsx                 the job list          → /driver
└── [orderCode].tsx           one job               → /driver/BNB-2026-000123

apps/mobile/src/features/driver/
├── driver.client.ts          API calls + response validation
├── JobCard.tsx               one row in the list
├── DispatchPanel.tsx         "Take this job"
└── DeliverPanel.tsx          code entry / customer-absent
```

expo-router is file-based, so `apps/mobile/src/app/driver/index.tsx` *is* the route. Screens
stay thin — they wire params and hooks to components in `features/`, the same split
the buyer screens already use. Read `apps/mobile/src/app/order/[code].tsx` before writing
yours; it is the closest existing thing.

---

## Session and role

### There is no bug to fix first — read this before you go looking

The old web plan opened with three session bugs. They were in the **website**, where
`SessionRole` was `'buyer' | 'admin'` and a driver got no session at all.

The app never had that. `apps/mobile/src/lib/sessionContext.tsx` holds the whole `SessionUser`
from the generated contracts, and `SessionUser.role` is
`'buyer' | 'agent' | 'admin' | 'driver'`. Nothing narrows it in between. A driver
signing in today already gets a session with the right role on it.

So: `useSession().user?.role === 'driver'` works now. Do not "fix" anything here.

### Where drivers land

`apps/mobile/src/app/auth.tsx:95` sends everybody to `/` after sign-in, which is the
marketplace — wrong for somebody at work. Branch on the role:

```tsx
router.replace(signedInUser.role === 'driver' ? '/driver' : '/');
```

Keep the onboarding branch intact. A driver has no reason to be onboarded as a buyer,
but the existing check runs first and should keep running.

### Gating the screens — and the one real blocker

A layout at `apps/mobile/src/app/driver/_layout.tsx` is the right place: check the role once,
redirect anybody else, and let both screens sit under it.

**`redirectFor` in `apps/mobile/src/lib/routeGuard.ts` will trap a driver before they ever
reach it.** Read that function now. A signed-in account whose `isOnboarded` is false
is sent to `/onboarding` from every route, and staff accounts are not onboarded —
onboarding asks a buyer what they are shopping for, which is nothing a driver has an
answer to. A driver signing in today is sent to `/onboarding` and stays there — every
attempt to reach `/driver` redirects back.

```
redirectFor({ isSignedIn: true, isOnboarded: false, route: 'driver' })  →  '/onboarding'
redirectFor({ isSignedIn: true, isOnboarded: true,  route: 'driver' })  →  null
```

It is a pure function with its own tests and no renderer, so fix it there. **Do not
fix it by letting drivers skip onboarding** — they get their own first-run screen
instead (`/driver/welcome`, [SCREENS.md](SCREENS.md#screen-0--first-run--driverwelcome-appsrcappdriverwelcometsx)),
which is where somebody finally explains the delivery code to them.

So the rule is not "staff are exempt", it is "staff onboard somewhere else".

**The gotcha before you write it:** `GuardState.route` is only the *first* path
segment — `apps/mobile/src/app/_layout.tsx:40` does `segments[0] ?? ''`. So `/driver` and
`/driver/welcome` both arrive as `'driver'`, and a naive redirect to the welcome
screen loops forever against itself. Pass the second segment too:

```ts
export interface GuardState {
  isRestoring: boolean;
  isSignedIn: boolean;
  isOnboarded: boolean;
  isDriver: boolean;
  /** The first path segment. '' is the home route. */
  route: string;
  /** The second, so '/driver' and '/driver/welcome' are tellable apart. */
  subRoute?: string;
}
```

```ts
// Staff do not answer buyer questions, but they do onboard — a driver has a
// name customers see and a proof model nobody has explained to them yet.
const home = isDriver ? '/driver' : '/';

if (!isOnboarded) {
  if (isDriver) return route === 'driver' && subRoute === 'welcome' ? null : '/driver/welcome';
  return route === 'onboarding' ? null : '/onboarding';
}

// Finished, and still on a screen that only existed to get you here.
return route === 'onboarding' || route === 'auth' ? home : null;
```

At the call site, `const subRoute = segments[1];` beside the existing line.

Note the last clause sends a finished driver to `home`, not `/` — a driver landing on
the marketplace is somebody at work looking at cement.

The four cases the tests must cover, because three of them are wrong today:

| Signed in as | Onboarded | On | Should go |
|---|---|---|---|
| driver | no | `driver` | `/driver/welcome` |
| driver | no | `driver` + `welcome` | stay — **this is the one that loops if you use `route` alone** |
| driver | yes | `driver` | stay |
| driver | yes | `auth` | `/driver` |
| buyer | no | `driver` | `/onboarding`, then `/` — a buyer has no business here |

`routeGuard.test.ts` is the pattern. Write these before any screen exists — it is the
cheapest test in the repo and it decides whether a driver reaches the app at all.

Two more things to get right, both of which the buyer screens already handle:

- **Wait for `isRestoring`.** The token is read from the Keychain asynchronously, so
  for a moment nobody is signed in even when somebody is. Redirecting during that
  moment throws every returning driver back to sign-in.
- **This hides UI, it does not protect data.** Every delivery endpoint re-checks the
  role server-side. That is the real guard; this is only so a buyer does not see a
  screen that will 403 anyway.

---

## The camera

`expo-image-picker`. Not `expo-camera` — you want the OS camera UI, which already has
a capture, review and retake flow the driver knows. Building that yourself is a week
of work to arrive somewhere worse.

```bash
pnpm --filter @buybuild/app exec expo install expo-image-picker
```

Three things that are not optional:

1. **A usage string in `app.json`**, or iOS rejects the build. Say what it is for in
   the driver's words — "Buy & Build uses the camera to photograph deliveries as
   proof" — not "camera access required".
2. **Handle a refusal.** A driver can say no, and can have said no permanently in
   Settings. The screen must explain what is now impossible and still let them finish
   with the delivery code, which is the better proof anyway.
3. **Compress before upload.** A modern phone photo is 4–8MB and the server's limit is
   8MB. Pass `quality` to the picker and check the result's size — a driver on one bar
   at a site gate should not be uploading 8MB.

`Linking.openURL('tel:+91…')` covers ringing the customer. No native module.

---

## Getting it onto a phone — do this before Phase 3, not after

**The app has never been built for distribution.** There is no `eas.json`, the version
is `0.1.0`, and nothing has been submitted anywhere. Expo Go is a development tool, not
something to hand to staff — a driver on Expo Go is one accidental tap away from a
blank screen nobody can debug at a site gate.

What Phase 2 has to produce:

| | |
|---|---|
| `eas.json` | Three profiles: `development`, `preview`, `production`. Standard shape, do not invent one |
| A development build | So the team can run the driver screens on a real device with the debugger attached |
| Internal distribution | An installable build for the handful of drivers, without a store listing |
| **EAS Update** | So a JS-only fix reaches an installed build without a new binary. This is what buys back what the PWA gave away for free |

EAS Update has one rule worth stating plainly: **never push a native change over the
air.** Adding `expo-image-picker` is a native change. It needs a new build, and an OTA
that assumes otherwise gives every driver a crash on open.

Credentials live in EAS. Nothing signing-related goes in the repo.

---

## Photo storage

**Decision: a Railway volume.** Not S3, not R2, not Supabase, not a `bytea` column.

The reasoning: the backend already runs on Railway, so this needs no new vendor
account, no new card and no decision from the client — three other things are already
blocked waiting on him. Photos live about a week and are then deleted, so the volume
stays a couple of GB and never grows. And because the session is already on the
request, serving a file through an authenticated Express route is *simpler* than
minting signed URLs against a bucket.

The ceilings, which are real and worth knowing:

- One volume attaches to one service — the backend cannot scale to two replicas.
- Deploys stop and start rather than overlapping, so there is a brief gap.
- It is a single disk. Lose it and you lose the photos, which are the entire evidence
  in a damage claim. The exposure is one week wide.

### This is built — do not build a second one

`apps/api/src/platform/storage/` shipped on 2026-09-10. `save(folder, bytes, contentType)`,
`read(key)`, `remove(key)`, over `node:fs` with no SDK. It is the only place in the
codebase that knows where bytes live, which is what keeps the volume swappable for R2
later.

Folders are `kyc` / `deliveries` / `products`. Yours is `deliveries` and it already
exists — you do not need to add it.

**Read `apps/api/src/modules/seller/` before writing the upload endpoint.** The KYC document
upload is the same shape you need, working, in production: raw body rather than
multipart, a content-type allowlist, one file per request, and a guarded read route
that sets `nosniff`. Copy it rather than inventing a second convention.

What the storage module already refuses, so you do not re-check it: anything that is
not JPEG, PNG, WebP or PDF; anything over 8MB; anything empty; and any key that would
climb out of the storage root.

Do not import a provider SDK anywhere. That is what would make the volume permanent.

### If you outgrow the volume — which provider

You do not need one today. When you do, the shortlist, all S3-compatible so the swap is
the one storage module plus environment variables:

| | Free tier | Egress | Verdict |
|---|---|---|---|
| **Cloudflare R2** | ~10GB | **Free** | **First choice.** Egress is the bill that surprises people, and here it is the admin opening photos during disputes |
| **Backblaze B2** | ~10GB | Free up to 3× stored | Solid second. Slightly more fiddly console |
| **Supabase Storage** | ~1GB | Metered | Only if the client already uses Supabase. 1GB is under what you need |
| **AWS S3** | 5GB, **12 months only** | Charged | Avoid. The free tier expires and egress bills grow quietly |

Figures were accurate a few months ago and storage pricing moves — check both before
anyone's card goes in.

Two things to be honest about when this comes up:

- **A free tier is not an SLA.** These photos are the evidence in damage disputes. At
  the point they matter commercially, being on somebody's free plan is a business
  decision, not a technical one — put it to the client rather than deciding it here.
- **Whatever you pick, it is still S3.** Write the module against the S3 API, keep the
  provider in environment variables, and the choice stays reversible.

### The deletion job is part of the work, not a follow-up

Photos are deleted when the claim window closes. If nobody writes that job, "until the
window closes" quietly becomes "forever" and the volume fills up — and you are also
holding photographs of customers' homes longer than you told anyone you would.

---

## Conventions to follow

Read `apps/mobile/src/features/orders/` before writing yours; it is the model.

- **`apiRequest` from `apps/mobile/src/lib/api.ts`.** The app authenticates with a bearer
  token from the Keychain, not a cookie — the website's `credentials: 'include'`
  pattern does not apply here and copying it gets you a silent 401.
- **Validate every response** with `parsedWith(zDeliveryJob)`. `zDeliveryJob` already
  exists in the generated contracts. A server that changes shape should fail loudly,
  not render nonsense.
- **Do not import `zod` directly.** It arrives through `@buybuild/contracts`.
- Errors come back as RFC 9457 problem documents and `apiRequest` throws `ApiError`
  with the `code` on it. Branch on `code`, show `detail`.

### Styling

`StyleSheet.create()` at module scope, matching the buyer screens. Do not build style
objects inline in JSX — it allocates on every render, and the job list re-renders on
every poll.

Match the app's existing colours. Do not introduce a palette for this: a driver
surface that looks like a different product is a support problem, and staff phones are
the ones least likely to be new and bright.

Two things the buyer screens already get right and you should copy: tap targets at
44pt, and layouts that survive the largest accessibility font. A driver reading a
delivery code in the sun with one hand is the actual use case.

