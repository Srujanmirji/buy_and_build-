# Driver screens — the API

Base path `/v1/delivery`. Mounted in `apps/api/src/app.ts:110`.
Source of truth is `packages/contracts/openapi.yaml` from line 933; types and validators are generated —
never hand-write them.

```bash
pnpm gen:contracts   # regenerates packages/contracts/generated/
```

## Authentication

The session is an **HttpOnly cookie**. JavaScript cannot read it, so every request
needs `credentials: 'include'` and nothing needs an `Authorization` header.

Every endpoint below re-checks the role on the server. `role` must be `driver` or
`admin` — admin is included deliberately so operations staff can unstick a job without
a second account. Anything else gets `403 NOT_A_DRIVER`.

---

## Onboarding a driver

`POST /v1/auth/onboarding` — the endpoint already exists and the buyer screen already
calls it. **It does not accept a driver today**, and that is the one backend change
Phase 1 needs.

`CompleteOnboardingRequest` in `packages/contracts/openapi.yaml:2508` requires `buyerRole`, `city`,
`pincode` and `fullName`. A driver has an answer to exactly one of those. "Building a
home" is not a thing a delivery driver is doing at work, and inventing a
`buyerRole: 'driver'` value would put staff into buyer segmentation and every report
built on it.

### The change

Make `buyerRole`, `city` and `pincode` required **for buyers only**, and branch on the
account's own role server-side — not on anything the client sends. A request that says
what role it is is a request that can lie about it.

```
POST /v1/auth/onboarding
  { "fullName": "Ravi Kumar" }          ← account role is driver
  { "fullName": "...", "buyerRole": "home_builder", "city": "...", "pincode": "..." }
```

Same response either way: the session user, with `isOnboarded` now true. The app reads
it back into the session — that is what releases the route guard.

### Rules

- **Branch on the server's idea of the role**, never the body. The role is on the
  account already; taking it from the request means anyone can onboard as staff.
- **Do not add `driver` to the `buyerRole` enum.** It is the buyer's *segment*, and
  the codebase has already been bitten once by a segment and an account role both being
  called "role" — see the Phase 0 note in the git history.
- **Keep it one endpoint.** A second `/v1/auth/onboarding/driver` is a second place to
  forget to set `is_onboarded`.
- Widen the schema, re-run `pnpm gen:contracts`, and the app's client needs no change
  beyond the fields it sends.

---

## `GET /v1/delivery/orders`

Everything this driver can act on: unclaimed paid work, plus whatever they are already
carrying. Ordered oldest-paid first — the person who has waited longest goes first.

Returns `DeliveryJob[]`. Validate with `zDeliveryJob` (already generated).

```ts
{
  orderCode: string;
  status: string;              // 'confirmed' = to collect, 'dispatched' = carrying
  sellerName: string | null;   // where to collect. null = the platform's own stock
  deliveryName: string;
  deliveryPhone: string;
  deliveryAddress: string;
  deliveryPincode: string;
  deliverySlot: string;
  totalPaise: number;          // integer paise. never a float, never rupees
  driverId: string | null;     // null = nobody has taken it
  dispatchedAt: string | null;
  deliveredAt: string | null;
}
```

**Split the list on `status` in the UI**, not on `driverId`:

- `confirmed` → *To collect*
- `dispatched` → *Carrying now*

Two things the server guarantees, so you do not need to filter for them:

- Only **paid** orders appear. An unpaid order is not a job; driving to a seller for
  goods nobody bought is a wasted morning.
- You never see another driver's in-progress work.

There is no polling and no push. Refresh on mount and on pull-to-refresh. Do not poll
on a timer — drivers are on mobile data.

---

## `POST /v1/delivery/orders/{orderCode}/dispatch`

Takes the job **and** marks the goods collected, in one step. No body.

```ts
{ orderCode: string }
```

A six-digit delivery code is generated here — rather than at payment, so it does not sit
around being guessable for days — and **only the customer is given it**, on their own
order screen. The driver never sees it: not in this response, not in the job list.

That is the whole proof model. The customer reads the code out at the door; the driver
types what they heard; the server compares. A code the driver already had would prove
nothing — they could close the job from anywhere — and the no-GPS decision rests on the
code proving the customer was there. *(Changed 2026-10-05: this response used to include
the code, with a note to show it on the job screen. Nothing consumed it yet.)*

Two drivers tapping *Take this job* at the same moment: exactly one wins. The guard is
the database write itself, not a check beforehand, so there is no race for you to
handle — just the error.

### Errors

| HTTP | `code` | What the driver should see | What the UI should do |
|---|---|---|---|
| 403 | `NOT_A_DRIVER` | This is for delivery staff. | Should be unreachable — the route is guarded. Log it. |
| 404 | `ORDER_NOT_FOUND` | No such order. | Drop it from the list, go back |
| 409 | `ORDER_NOT_PAID` | That order has not been paid for yet. | Drop it from the list |
| 409 | `ALREADY_TAKEN` | Another driver has already taken that one. | **Remove it from the list and say so.** Do not leave it looking available |
| 409 | `ALREADY_DISPATCHED` | That order has already left the seller. | Refetch the list |

`ALREADY_TAKEN` is the one that actually happens. Get it right: a driver who taps and
sees a generic red box will tap again, then ring the office.

---

## `POST /v1/delivery/orders/{orderCode}/deliver`

Records the handover and how it was proven.

```ts
// the customer read out their code
{ deliveryCode: "486946" }

// the customer was not there
{ customerAbsent: true }
```

Send one or the other. Sending neither is `400 DELIVERY_CODE_REQUIRED`.

```ts
{
  orderCode: string;
  deliveredAt: string;                      // server clock, not the phone's
  deliveryConfirmation: 'otp' | 'photo';
}
```

### Why the two are not the same thing

`otp` means the customer acknowledged receipt. `photo` means goods were left and
nobody acknowledged anything. A later damage claim against the second rests entirely
on one photograph taken by our own driver. The server stores which one happened, and
the UI must not blur them.

**`customerAbsent` has to be deliberate.** Do not let a driver reach it by leaving the
code field empty and pressing the same button. If skipping the code is as easy as
entering one, every delivery quietly becomes the weaker kind of proof, and the platform
loses arguments it should win. Design detail in [SCREENS.md](SCREENS.md).

### Errors

| HTTP | `code` | What the driver should see | What the UI should do |
|---|---|---|---|
| 400 | `DELIVERY_CODE_REQUIRED` | Enter the code the customer gives you, or say they were not there. | Focus the field |
| 400 | `DELIVERY_CODE_WRONG` | That code does not match this order. | **Stay on the screen, keep the field, let them retype.** Do not navigate away |
| 404 | `ORDER_NOT_FOUND` | No such order. | Back to the list |
| 409 | `NOT_DISPATCHED` | *"Collect the goods from the seller first"* or *"That order is already delivered"* — the server picks | Refetch and follow the status |
| 409 | `NOT_YOURS` | That order is not assigned to you. | Refetch the list |

A correct code from the wrong driver's phone still fails. That is deliberate.

---

## Reading errors

Every failure is an RFC 9457 problem document:

```ts
{ type, title, status, code, detail?, requestId? }
```

- **Branch on `code`** — it is stable and meant for exactly that.
- **Show `detail`** — it is a sentence written for a person. Do not write your own
  copy for these; the wording above comes from the server and was chosen for a driver
  standing at a gate.
- Never show `type`, `status` or `requestId` to a driver. `requestId` goes in the
  console, for support.

Use `problemMessage` from `apps/web/src/shared/api/problem.ts`. Do not write a fourth copy of
that helper — the codebase already deleted three.

---

## Photos — the endpoint is not built, the storage under it is

**The storage module shipped on 2026-09-10.** `apps/api/src/platform/storage/` — do not
build a second one, and read
[ARCHITECTURE.md](ARCHITECTURE.md#this-is-built--do-not-build-a-second-one) before you
start. The `deliveries` folder already exists.

**What you are building is the endpoint above it**, and there is a working example of
exactly this shape in production: the seller KYC document upload in
`apps/api/src/modules/seller/`. Same problem — a private file, uploaded by one person, read
by another, guarded on both sides. Copy it.

### What the client asked for

The seller photographs after loading, the driver photographs after unloading. If one
of them cannot, the other's photos stand. Both sets are kept until the claim window
closes, then deleted.

### Suggested shape

Raw body, not multipart — matching the KYC upload. Express parses neither, and one
file per request with a type that must be allowlisted anyway makes multipart a
dependency bought for nothing.

```
PUT  /v1/delivery/orders/{orderCode}/photos/{stage}    stage: loading | unloading
  body:         the image itself, with a matching Content-Type
  Content-Type: image/jpeg | image/png | image/webp
  → { photoId, sizeBytes, uploadedAt }

GET  /v1/delivery/photos/{photoId}
  → the image bytes, only for: the driver who took it, the seller on that order,
    the customer on that order, or an admin
```

### Rules

- **Authorise the read.** These are photographs of a customer's house, their gate,
  their name on a delivery note. A guessable public URL is not acceptable.
- **Compress on the phone before upload.** A modern phone camera produces 4–8MB and
  the server's ceiling is 8MB; a driver on mobile data at a site gate should be sending
  a few hundred KB. `expo-image-picker` takes a `quality` option — use it, then check
  the result's size before sending.
- **The size cap and the type allowlist are already server-side**, in the storage
  module. You do not need to re-check them; you do need to turn what it throws into
  something a driver can read.
- **`nosniff` on the read route.** Without it a browser can derive its own type from
  the bytes and ignore the allowlist entirely. The KYC read route shows the headers.
- **Write the deletion job in the same pull request.** Not after. See ARCHITECTURE.md.

### Sequencing

The job list, addresses, tap-to-call, taking a job and the OTP path do not touch
photos, and they are most of the app. **Build those first and ship them.** The
delivery-confirmation panel gets a second pass when storage lands — one screen's lower
half plus a file input, not a rewrite.
