# Driver PWA — architecture

## Where the code goes

Inside the existing website (`frontend/`). Not a new package, not a new repo, not a
new deployment.

The reason is that the website already has the four things this needs and the Expo app
does not: phone-OTP sign-in, a role-gated route pattern, an API client convention with
response validation, and a deployment. A `/driver` route inherits all of it.

```
frontend/src/features/driver/
├── driver.client.ts          API calls + response validation
├── DriverJobsPage.tsx        the job list          → /driver
├── DriverJobPage.tsx         one job               → /driver/:orderCode
└── components/
    ├── JobCard.tsx           one row in the list
    ├── DispatchPanel.tsx     "Take this job"
    └── DeliverPanel.tsx      code entry / customer-absent
```

Register both pages in `frontend/src/routes/router.tsx`, lazily, next to `admin`:

```tsx
const DriverJobsPage = lazy(() =>
  import('../features/driver/DriverJobsPage').then((m) => ({ default: m.DriverJobsPage })),
);

// in the children array:
{
  path: 'driver',
  element: (
    <RequireAuth role="driver">
      <DriverJobsPage />
    </RequireAuth>
  ),
},
{
  path: 'driver/:orderCode',
  element: (
    <RequireAuth role="driver">
      <DriverJobPage />
    </RequireAuth>
  ),
},
```

Lazy matters here for the same reason it matters for `admin`: a customer browsing
cement should never download the delivery console.

---

## Session and role

### The bug you must fix first

`frontend/src/lib/sessionStore.ts:28`:

```ts
export type SessionRole = 'buyer' | 'admin';
```

`getSession()` returns `null` when the stored role is anything else, so a driver would
be signed out on every page load with no error to explain it.

`frontend/src/features/auth/AuthPage.tsx:40`:

```ts
setSession(signedInUser);   // role defaults to 'buyer'
```

The server already sends the real role on `SessionUser.role` — including `driver`.
The browser ignores it. Every normal sign-in becomes a buyer today; `admin` only works
because `DevLoginPage` passes the role by hand.

### The fix

```ts
// sessionStore.ts
export type SessionRole = 'buyer' | 'agent' | 'admin' | 'driver';
```

Widen the guard in `getSession()` to match, and in both `AuthPage` handlers pass the
role the server sent rather than letting it default:

```ts
setSession(signedInUser, signedInUser.role);
```

Check what `UserProfile` in `frontend/src/features/auth/types.ts` actually carries
before you write that line — if `role` is missing or narrowed there, widen it too, and
widen `UserProfile` and `AdminUser` in `openapi.yaml` (they still list only
`buyer | agent | admin`) then re-run `pnpm gen:contracts`.

**This fixes admin sign-in as a side effect.** Say so in the commit message; it is not
an accident worth hiding.

### Where drivers land

A driver who opens `/` sees the marketplace, which is wrong for someone at work. After
sign-in, send `role === 'driver'` to `/driver` instead of `/account`. That is a change
to `DEFAULT_LANDING` handling in `AuthPage.tsx` — keep the `?redirect=` behaviour
intact, because `RequireAuth` depends on it.

---

## PWA setup

Use `vite-plugin-pwa`. It generates the manifest and service worker from Vite config
rather than leaving hand-written files to drift.

```bash
pnpm --filter frontend add -D vite-plugin-pwa
```

### Manifest

Icons already exist in `frontend/public/`: `favicon-512.png` and `apple-touch-icon.png`.
Use them; do not generate a second set.

```ts
// vite.config.ts
VitePWA({
  registerType: 'autoUpdate',
  includeAssets: ['favicon-32.png', 'apple-touch-icon.png'],
  manifest: {
    name: 'Buy & Build Delivery',
    short_name: 'BNB Delivery',
    description: 'Delivery jobs for Buy & Build staff',
    start_url: '/driver',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F9F9F9',
    theme_color: '#092634',
    icons: [
      { src: '/favicon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  },
})
```

`start_url: '/driver'` is the point of the whole exercise — the home-screen icon opens
the job list, not the shop. The colours are the brand navy and off-white from
`DESIGN_SYSTEM.md`; do not invent new ones.

### Service worker — what to cache and what not to

**Cache the app shell.** A driver at a site gate on one bar should get the interface
and an honest "can't reach the server" message, not a browser error page.

**Do not cache API responses.** A stale job list sends a driver to a seller for an
order somebody else already collected. Network-only for everything under `/v1/`.

**Do not build offline write queueing.** Queuing a delivery confirmation to sync later
means the server learns about a delivery minutes or hours after it happened, and the
`deliveredAt` timestamp is the start of the seller's payment hold. Getting that wrong
is a money bug. If drivers report real signal problems, solve it then, deliberately.

### Install prompt

Do not build a custom install banner. Android Chrome offers its own. Add one line of
text on the job list telling drivers they can add it to their home screen; that is
enough for a team you can talk to directly.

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

### Keep the choice reversible

Put the storage behind a thin module — `save(file) → path`, `read(path) → stream`,
`remove(path)` — in one file, `backend/modules/storage/`. Nothing else in the codebase
should know where bytes live. If you later need replicas, or a CDN, or the photos must
outlive their window, you swap that one file for an S3 client.

Do not import a provider SDK anywhere else. That is what makes the decision permanent.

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

Read one existing client before writing yours —
`frontend/src/features/orders/orders.client.ts` is the model.

- `fetch(path, { credentials: 'include' })` — the session is an HttpOnly cookie
- Validate every response against the generated zod schema (`zDeliveryJob` exists
  already). A server that changes shape should fail loudly, not render nonsense.
- **Do not import `zod` directly.** It is not a frontend dependency; it arrives
  transitively through `@buybuild/contracts`. Importing it breaks the build later for
  no visible reason. Use the `arrayOf` pattern in the orders client.
- Errors are RFC 9457 problem documents. Use `problemMessage` from `lib/problem.ts`;
  branch on `code`, show `detail` to the driver.

### Styling

The site has a design system — read `DESIGN_SYSTEM.md`. Off-white ground `#F9F9F9`,
navy `#092634` for text and structure, blue `#004E72` for interaction, orange `#FF6E42`
for primary actions only. Orange is never body text.

Two traps documented there and worth repeating: Tailwind config changes do **not**
hot-reload, and `Card` sets its own background so a `className="bg-…"` on it silently
loses.

Do not introduce a new palette for this. A driver app that looks like a different
product is a support problem.
