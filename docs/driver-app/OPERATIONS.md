# Deliveries page — what the client watches

A page in the **admin console** showing what the drivers did. This is what the client
asked for when he said he wants to see whether a driver collected and delivered.

Separate surface from the driver screens, same feature. Without it a driver can record a
perfect delivery and nobody will ever see it.

---

## No GPS. Read this before anyone suggests it

The question "did the driver actually deliver it?" is already answered, and better
than a coordinate would answer it.

GPS proves **a phone was at a place**. A driver could stand outside the gate and tap
*delivered*.

The delivery code proves **the customer was in front of the driver**, because the
customer is the only person who has it — they read it off their own order screen.

So the evidence is already stronger than the thing GPS would add, and adding it would
mean tracking staff location, which is personal data under the DPDP Act and captures
where people go after their shift ends. Full reasoning in `docs/architecture/DECISIONS.md`,
entry dated 2026-09-07. **Do not build location capture into this feature.**

---

## Everything on this page already exists in the database

No new columns. No migration. These are on `orders`, in production, today:

| Column | Shows as |
|---|---|
| `driver_id` | Which driver — join `identity.users` for the name |
| `dispatched_at` | Collected at |
| `delivered_at` | Delivered at |
| `delivery_confirmation` | `otp` → *Code* · `photo` → *Photo* · `null` → not delivered |
| `status` | `confirmed` / `dispatched` / `delivered` |
| `order_code`, `delivery_name`, `delivery_pincode`, `total_paise` | Identifying the job |

---

## The screen

```
Deliveries                                  [ All ▾ ]  [ Today ▾ ]

Order      Driver    Collected   Delivered   Proof    Took
#BNB2419   Ravi      9:14 AM     11:02 AM    Code     1h 48m
#BNB2417   Ravi      8:30 AM     10:15 AM    Photo    1h 45m
#BNB2421   Suresh    10:05 AM    —           —        3h 20m  ⚠
#BNB2422   —         —           —           —        awaiting collection
```

### The row that matters

`#BNB2421` — collected three hours ago, still not delivered. **That is the whole point
of this page.** It is the row that earns a phone call, and it should be visually
obvious without the client scanning a table.

Sort so exceptions surface: still-out deliveries first, longest-waiting at the top.
Completed work is reference, not news.

### Proof column

Show `Code` and `Photo` as visibly different — a photo delivery means nobody
acknowledged receipt, and it is the one a damage claim will turn on. Do not render
both as a generic green tick.

### Filters

Driver, and a date range defaulting to today. Nothing else until somebody asks.

---

## What to build

### Backend — one endpoint

```
GET /v1/admin/deliveries?driverId=&from=&to=
```

Admin only, same guard as every other admin route. Add it to
`apps/api/src/modules/admin/` — a query on `orders` left-joined to `identity.users` for the
driver name and `identity.sellers` for the collection point.

`admin.repository.ts` already reads `orders` for the revenue tiles
(`admin.repository.ts:78`), so the join pattern is there to copy.

**Document it in `packages/contracts/openapi.yaml` and run `pnpm gen:contracts`** before writing any
frontend code. Types are generated in this repo, never hand-written.

Paginate it. An unbounded query over every order the platform has ever taken is a
problem that arrives quietly, months later.

### Frontend — one view

`apps/web/src/features/admin/components/DeliveriesView.tsx`, registered as a tab in the
admin console next to the others. Follow `SellersView.tsx` or `LedgerView.tsx` for the
table, filter and empty-state conventions — do not invent a new table style.

### Computed, not stored

*Took* is `delivered_at − dispatched_at`, worked out at render. Do not add a duration
column; it would be a second copy of a fact the timestamps already carry, and copies
drift.

---

## States

| State | What to show |
|---|---|
| Loading | Skeleton rows |
| Empty | *"No deliveries in this period."* Not an error |
| Error | The server's `detail`, and a retry |
| Nothing dispatched yet | Still show awaiting-collection orders — an empty page when four orders are waiting reads as broken |

---

## Where this sits in the plan

**Phase 1.5** — alongside the driver screens, before the app is packaged. See the phase
list in [README.md](README.md#the-order-of-work).

It has no dependency on the driver screens and touches different files — it is a page
on the website, unaffected by the move to the app — so it can be built
in parallel by a second person if you have one.
