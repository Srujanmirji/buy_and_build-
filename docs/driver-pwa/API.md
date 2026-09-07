# Driver PWA — the API

Base path `/v1/delivery`. Mounted in `backend/src/app.ts:110`.
Source of truth is `openapi.yaml` from line 933; types and validators are generated —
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
{ orderCode: string; deliveryCode: string }   // deliveryCode is six digits
```

The code is generated here rather than at payment, so it does not sit around being
guessable for days before it means anything. The customer sees the same code on their
own order screen. **Show it to the driver once, on the job screen** — they will be
reading it back from the customer, not typing it from memory.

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

Use `problemMessage` from `frontend/src/lib/problem.ts`. Do not write a fourth copy of
that helper — the codebase already deleted three.

---

## Photos — not built yet

**Nothing below exists.** You are building it. The storage decision is made and
explained in [ARCHITECTURE.md](ARCHITECTURE.md#photo-storage): a Railway volume behind
a thin module.

### What the client asked for

The seller photographs after loading, the driver photographs after unloading. If one
of them cannot, the other's photos stand. Both sets are kept until the claim window
closes, then deleted.

### Suggested shape

```
POST /v1/delivery/orders/{orderCode}/photos    multipart/form-data
  file:  the image
  stage: 'loading' | 'unloading'
  → { photoId, url }

GET  /v1/delivery/photos/{photoId}
  → the image bytes, only for: the driver who took it, the seller on that order,
    the customer on that order, or an admin
```

### Rules

- **Authorise the read.** These are photographs of a customer's house, their gate,
  their name on a delivery note. A guessable public URL is not acceptable.
- **Compress on the phone before upload.** A modern phone camera produces 4–8MB; a
  driver on mobile data at a site should be sending a few hundred KB. Canvas-resize to
  around 1600px on the long edge and re-encode as JPEG.
- **Cap the size server-side too.** The phone is not a trust boundary.
- **Validate it is actually an image**, by content, not by filename.
- **Write the deletion job in the same pull request.** Not after. See ARCHITECTURE.md.

### Sequencing

The job list, addresses, tap-to-call, taking a job and the OTP path do not touch
photos, and they are most of the app. **Build those first and ship them.** The
delivery-confirmation panel gets a second pass when storage lands — one screen's lower
half plus a file input, not a rewrite.
