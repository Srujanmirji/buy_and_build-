# Notifications — the spec

An inbox of things that happened to you — *your order is on the way*, *your seller
application was approved* — and a buzz on your phone when one arrives.

**Status (2026-12-28):** built: the tables, the events, the inbox API, the website inbox
and push. Where the build corrected this
spec, the table below says so.

---

## Scope

| In v1 | Not in v1 |
|---|---|
| An inbox, on the website and in the app | WhatsApp — see [Open questions](#open-questions-for-the-client) |
| Push notifications to the Expo app | Web push (service workers, VAPID) |
| The nine events in [the catalogue](#the-v1-events) | SMS, email |
| | Driver "new job" alerts — the driver app does not exist yet |

---

## The one rule: the notification is written in the same transaction as the event

Everything else in this document is detail. This is the design.

When an order is marked delivered, two things must happen: the order row changes, and
the customer is told. If those are two separate writes — Postgres, then a queue, then a
push — either can fail without the other:

- The order commits, the notification is lost → the customer never hears their cement
  arrived
- The notification goes out, the order rolls back → the customer is told "delivered"
  for a delivery that did not happen

So the notification **row** is inserted inside the same database transaction as the
change that caused it. If the delivery rolls back, so does the notification. There is
no state in which they disagree.

The **push** is different: it is an HTTP call to Expo, which cannot be rolled back. It
happens *after* the transaction commits, driven by the row. That is the outbox pattern,
and it is why this needs no Kafka, no Redis and no queue — the outbox is a Postgres
table you were going to need anyway.

### What this means for module boundaries

The project rule is that modules only touch their own schema. Notifications get their
own — `notifications` — and other modules never import its tables. They call the
service, **passing their transaction**:

```ts
await this.database.transaction(async (tx) => {
  const order = await markDelivered(tx, orderCode);
  await notifications.record(tx, {
    userId: order.userId,
    kind: 'order_delivered',
    title: 'Delivered',
    body: `#${order.code} was delivered. Something wrong? Tell us within ${holdDays} days.`,
    link: `/order/${order.code}`,
    dedupeKey: `order:${order.code}:delivered`,
  });
});
```

The orders module never sees the notifications table. The notifications module never
sees the orders table. The transaction is the only thing that crosses.

**`dispatch` and `deliver` in `delivery.repository.ts` are single `UPDATE` statements
today, not transactions.** Wrap each in `this.database.transaction` as part of this
work. `markPaid` in `orders.repository.ts` already is one.

---

## The tables

New schema: `notifications`. FKs to `identity.users` only.

### `notifications.notifications`

```ts
export const notificationsSchema = pgSchema('notifications');

export const notifications = notificationsSchema.table(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Which event. One of the catalogue below — checked, so a typo is a 400, not a row. */
    kind: text('kind').notNull(),
    /** Rendered, and lock-screen safe — see "What never goes in a notification". */
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** An in-app path. Never a URL. Null when there is nowhere useful to go. */
    link: text('link'),
    /**
     * Set when an event can only happen once per thing — `order:BNB-…:paid`.
     * Razorpay sends duplicate webhooks; this is what stops a duplicate "Order
     * confirmed". Null for events that legitimately repeat, like a second
     * support reply. Postgres allows any number of nulls under a unique index.
     */
    dedupeKey: text('dedupe_key').unique(),
    readAt: timestamp('read_at', { withTimezone: true }),
    pushStatus: text('push_status').notNull().default('pending'),
    pushAttempts: smallint('push_attempts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Built from NOTIFICATION_KINDS, so adding a kind is one line there and a
    // generated migration that drops and re-adds this check. The table below
    // lists every kind.
    check(
      'notifications_kind_check',
      sql.raw(`kind in (${NOTIFICATION_KINDS.map((kind) => `'${kind}'`).join(', ')})`),
    ),
    check('notifications_title_check', sql`length(btrim(${table.title})) between 1 and 80`),
    check('notifications_body_check', sql`length(${table.body}) between 1 and 240`),
    // An in-app path only. A notification that can open an arbitrary URL is a
    // phishing link the moment any part of its text comes from a user.
    check('notifications_link_check', sql`${table.link} is null or ${table.link} ~ '^/[A-Za-z0-9/_-]*$'`),
    check('notifications_push_status_check', sql`${table.pushStatus} in
      ('pending', 'sending', 'sent', 'no_device', 'failed')`),
    // The inbox, newest first.
    index('notifications_inbox_idx').on(table.userId, table.createdAt.desc()),
    // The badge. Partial, so it stays the size of what is unread, not of history.
    index('notifications_unread_idx').on(table.userId).where(sql`${table.readAt} is null`),
    // The push sweeper. Partial for the same reason.
    index('notifications_push_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.pushStatus} in ('pending', 'sending')`),
  ],
);
```

**Why the text is stored rendered** rather than as `kind` + parameters rendered on
read: it is what the person was actually sent, it survives copy changes, and the push
needs rendered text at send time anyway.
*Ceiling:* old notifications stay in English when the app is translated. When Kannada
or Hindi lands, move to `kind` + `params jsonb` rendered on read. Not before.

**Why push state is columns on the row** rather than a separate table: when WhatsApp
arrives it is a second set of columns — `whatsapp_status`, `whatsapp_attempts` — on the
same row. One event, one row, one place to look when a customer says "I never got told".

### `notifications.devices`

```ts
export const devices = notificationsSchema.table(
  'devices',
  {
    /**
     * The Expo push token. The primary key on purpose: a token belongs to at
     * most one account. When a phone changes hands and somebody else signs in,
     * registering the token moves it — otherwise the previous owner's order
     * updates keep arriving on a phone they sold.
     */
    token: text('token').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('devices_platform_check', sql`${table.platform} in ('android', 'ios')`),
    check('devices_token_check', sql`${table.token} ~ '^ExponentPushToken\\[.+\\]$'`),
    index('devices_user_idx').on(table.userId),
  ],
);
```

One person, several phones: several rows. Registering upserts on `token`, setting
`user_id` to whoever is signing in now.

---

## The v1 events

Every one is a real state change that exists in the code today. Line numbers drift;
the method names are the anchor.

| `kind` | Written in | To | Title | Body | Link | `dedupeKey` |
|---|---|---|---|---|---|---|
| `order_confirmed` | `orders.repository` `markPaid` | buyer — `orders.user_id` | Order confirmed | #CODE · ₹48,200. We will tell you when it is on the way. | `/order/CODE` | `order:CODE:confirmed` |
| `order_received` | `markPaid` | seller — `orders.seller_id` → seller's user. **Skip when null**: that is the platform's own stock | New order | #CODE · ₹48,200 · 3 items. | `/seller` | `order:CODE:received` |
| `order_dispatched` | `delivery.repository` `dispatch` | buyer | On the way | #CODE has left with your driver. Your delivery code is in the app. | `/order/CODE` | `order:CODE:dispatched` |
| `order_delivered` | `delivery.repository` `deliver` | buyer | Delivered | #CODE was delivered. Something wrong? Tell us within *N* days. | `/order/CODE` | `order:CODE:delivered` |
| `order_delivered_seller` | `deliver` | seller | Delivered | #CODE was delivered. Your payment is released on *date*. | `/seller` | `order:CODE:delivered_seller` |
| `order_cancelled` | `orders.repository` `cancelUnpaid`, from the daily expiry only (`OrdersService.expireUnpaidOrders`). **Not** when buyers cancel it themselves: they just did | buyer | Order cancelled | #CODE wasn't paid within 3 days, so we cancelled it. You weren't charged. | `/order/CODE` | `order:CODE:cancelled` |
| `order_refunded` | `refunds.repository` `settle`, when a refund succeeds (Cashfree SUCCESS, from the request, the webhook or the reconciler, whichever settles it). Never for a failed refund | buyer | Refund issued, or **Order cancelled and refunded** when this refund completed the total and cancelled the order | #CODE · ₹10,000 refunded. It can take a few working days to reach your account. Paise are shown when there are any (₹1,000.50), never rounded | `/order/CODE` | `refund:REFUND_ID:succeeded` (one per refund, so each partial refund is told once) |
| `order_refunded_seller` | `settle`, with `order_refunded` | seller. **Skip when null**: platform stock | Order cancelled, or Refund on #CODE | Cancelled: #CODE was cancelled and the buyer refunded. Don't send it. (Already dispatched: It's already with the driver; we'll be in touch about getting it back.) Otherwise (partial, or a return on a delivered order): ₹10,000 of #CODE refunded to the buyer. Your payout goes down to match. | `/seller/orders` | `refund:REFUND_ID:seller` |
| `payment_unapplied` | `unapplied-payments.repository` `hold`, the first time a payment no order can take is held (after the order was cancelled, on an earlier attempt, for a different amount, or a second payment) | buyer. **Skip when the payment names no order of ours** | Payment to be refunded | We received ₹2,560 for #CODE after it was cancelled. We'll refund it to you. (Or: on an earlier payment attempt / which didn't match the order total / a second payment of ₹2,560 for #CODE.) The refund, when staff make it, is told by `order_refunded` | `/order/CODE` | `unapplied:PAYMENT_ID` |
| `payout_account_changed` | `referral.service` `setPayoutAccount`, in the transaction that saves it, every time an agent sets or changes their payout bank account (a fresh OTP is required) | the agent | Your payout bank account was changed | Referral payouts now go to the account ending 7890. If you did not do this, contact support straight away. Never the full number | `/agent/earnings` | none: every change is told |
| `phone_changed` | `phone-change.service`, in the transaction that moves the account to its new number | the account | Your phone number was changed | If this was not you, contact support. **Never either number** | `/support` | none: every change is told |
| `seller_application_approved` | `seller.repository` `review` | applicant | You can start selling | Your application BNB-SELLER-… is approved. | `/seller` | — |
| `seller_application_rejected` | `review` | applicant | Application not approved | The reviewer's feedback, trimmed to fit. | `/sell` | — |
| `seller_application_more_info` | `review` | applicant | We need a little more | The reviewer's feedback, trimmed to fit. | `/sell` | — |
| `agent_application_approved` | `agent-applications.repository` `review` | applicant | You are a Buy N Build agent | Application BNB-AGENT-… is approved. Post properties and earn… | `/agent/dashboard` | — |
| `agent_application_rejected` | `review` | applicant | Agent application not approved | The reviewer's feedback, trimmed to fit. | `/agent/application-status` | — |
| `agent_application_more_info` | `review` | applicant | We need a little more | The reviewer's feedback, trimmed to fit. | `/agent/application-status` | — |
| `support_replied` | `support.repository` `respond`, status `answered` only | ticket's `user_id`. **Skip when null** — a signed-out visitor's ticket has no inbox | We answered your request | Request TKT-… has been answered. **Never the response note** — it is the admin's record of what was said, shown on no customer screen | `/support` | — |
| `listing_approved` | `estate.repository` `setModerationResult` | `posted_by_user_id` | Your listing is live | *Listing title* | `/properties/PROP-…` — the website and the app both resolve the listing code | — |
| `listing_rejected` | `setModerationResult` | `posted_by_user_id` | Listing not approved; a live listing taken down from the review queue gets "Listing taken down" and its body (below) | The moderator's reason — the form requires it to be customer-safe | `/sell/listed`, where the app shows the note in full | — |
| `listing_rejected` | `estate.repository` `takeDown`, an admin's take-down outside review (a complaint by phone or email) | `posted_by_user_id` | Listing taken down | The listing's title, that it can be posted again, then the admin's reason (required, customer-safe) | `/sell/listed`, where the app shows the note in full | — |
| `listing_rejected` | `listing-reports.repository` `resolve`, when an admin takes down a reported listing | `posted_by_user_id` | Listing taken down | The listing's title, that it can be posted again, then the admin's reason (required, customer-safe) | `/sell/listed`, where the app shows the note in full | — |
| `listing_paused` | `listing-reports.repository` `report`, when the third different person reports it | `posted_by_user_id` | Listing paused for a check | *Listing title*, and that it is hidden from search. Never who reported it or why — the reporter is often a neighbour or tenant | `/sell/listed` | — |
| `listing_restored` | `listing-reports.repository` `resolve`, when an admin dismisses the reports on a hidden listing | `posted_by_user_id` | Your listing is live again | *Listing title* | `/properties/PROP-…` | — |
| `contact_revealed` | `reveals.repository` `spend`, only when a new reveal is recorded and the revealer is not the owner | listing's or provider's `posted_by_user_id` | Someone asked for your number | A buyer saw your number on *listing title*. **Never the buyer's name or number** — both are on `/account/leads`, behind sign-in | `/account/leads` | `reveal:TYPE:CODE:BUYER_ID` |
| `enquiry_received` | `reveals.repository` `sendEnquiry`, only when a new enquiry is recorded and the buyer is not the owner | the project's or listing's `posted_by_user_id` | New enquiry | A buyer sent an enquiry about *project name or listing title*. **Never the buyer's name, number or message** — all on `/account/leads`, behind sign-in | `/account/leads` | `enquiry:TYPE:CODE:BUYER_ID` |
| `service_update` | `trades.repository` `recordInterest`, when a customer taps "I'm interested" on a business. **Skip when the owner's account is closed** | the business's `posted_by_user_id` | Someone is interested | A customer is interested in *business name*. See which service and area under My business. **Never who, and never the service or area here**: both are the customer's own words | `/account/business` | `interest:PROVIDER_ID:CUSTOMER_ID` (tapping again tells nobody twice) |
| `requirement_response` | `requirements.repository` `respond`, when a new response is recorded (one per responder per requirement) | the requirement's `user_id` | New response to your requirement | Someone responded to what you are looking for in *city*. **Never who, their number or their message** — all on `/properties/requirements/mine`, behind sign-in | `/properties/requirements/mine` | `requirement:REQUIREMENT_ID:RESPONDER_ID` |
| `requirement_response` | `requirement-reports.repository` `resolve`, when an admin takes down a reported requirement | the requirement's `user_id` | Your requirement was removed | The admin's reason, required and customer-safe | `/properties/requirements/mine`, which shows it in full | — |
| `requirement_answered` | `requirements.repository` `reply`, when the buyer answers a response (once per response) | the response's `responder_user_id` | A buyer answered you | A buyer answered what you sent about their requirement in *city*. **Never the buyer's name, number or message** — on `GET /v1/listings/requirements/answers`, behind sign-in | `/properties/requirements` | `requirement-answer:RESPONSE_ID` |
| `listing_expiring` | `EstateService.expireStaleListings`, daily, on day 53 of a live listing's 60 days | `posted_by_user_id` | Is *title* still available? | It leaves search in 7 days unless you keep it live… | `/sell/listed` | `listing-expiring:PROP-…:CONFIRMED_AT` (one per period, so a renewed listing is reminded again) |
| `listing_expired` | `EstateService.expireStaleListings`, daily, on day 60 or later, only after this period's reminder is 7 days old | `posted_by_user_id` | Your listing has expired | *Title* is out of search… Renew it from My listings | `/sell/listed` | `listing-expired:PROP-…:CONFIRMED_AT` |
| `listing_photo_removed` | `estate.repository` `removePhotoByAdmin`, an admin removing one photo or floor plan with a reason (`POST /v1/listings/admin/{id}/photos/{photoId}/remove`) | `posted_by_user_id` | A photo was removed | We removed a photo from *PROP-…*: "*reason*" — the admin's reason, phones scrubbed by `prepare` | `/sell/listed` | — |
| `saved_listing_unavailable` | `EstateService.setAvailability`, when a live listing is marked sold or rented | every saver (`estate.shortlisted_listings`) except the owner and anyone the owner blocked | A property you saved was sold / rented | “Title” is no longer available. Open it to find similar properties. | `/properties/PROP-…` | none |
| `saved_listing_price_drop` | `EstateService.update`, when a live listing's sale price or monthly rent ends strictly lower | the same savers, at most one per saver per listing per 24 hours (`shortlisted_listings.price_notified_at`) | The price dropped on a property you saved | “Title” is now ₹X, down from ₹Y. | `/properties/PROP-…` | none |
| `material_enquiry_received` | `orders.repository` `sendMaterialEnquiries`, once for each shop in a send, whether it was one product or a list. A product a buyer asked that shop about in the last 7 days is not sent again | the seller's `user_id` | New enquiry | A buyer near *pincode* asked about *first product name* and *N* more (the name alone for one product, "your products" for none). **Never the buyer's name or number** — on `/seller/enquiries`, behind sign-in | `/seller/enquiries` | `material-enquiry:ENQUIRY_ID` (that shop's first row of the send, so asking again later alerts again) |

Notes that matter:

- **The insert in `markPaid` goes after the row-exists guard**, next to the stock
  decrement. That guard is what makes a duplicate Razorpay webhook a no-op; above it,
  the second webhook writes a second notification. `dedupeKey` is the belt to that
  pair of braces — insert with `on conflict (dedupe_key) do nothing`.
- **`order_delivered` tells the buyer the damage window.** *N* is
  `payouts.settings.hold_days`, read in the same transaction. That is the first time
  anybody tells a customer how long they have to report a problem.
- **`order_delivered_seller` tells the seller the release date.** That date is
  `payout_release_at`, stamped in the same transaction. It covers "when do I get paid"
  without a second notification when the money releases — which would need a
  time-based job, because releasing is a comparison against `now()`, not a write.
- **Seller application reviews have no `dedupeKey`.** An application can be sent back,
  fixed, and reviewed again, and each decision deserves its own notification.
- **A link the app has no screen for opens the inbox.** Sellers have no screen in the
  app, so `/seller` opens the inbox there and the seller workspace on the web. One rule
  in the app's link handler, not a special case per kind.

---

## What never goes in a notification

Push previews are shown **on the lock screen**, to anybody holding the phone. Title and
body are written as if a stranger will read them, because sometimes one will. Anything
sensitive lives behind the link, behind sign-in.

1. **Never a phone number.** Not the driver's, not the customer's, not a lead's. This
   is the project's contact-gating rule — a number in a notification body is a number
   in a serialised payload, and the rule is that it is never there unless revealed.
2. **Never the delivery code.** It is the proof the customer was standing in front of
   the driver. On a lock screen it is proof of nothing. *"Your delivery code is in the
   app"* — they open the app to read it. Write a test that asserts no notification body
   contains its order's `delivery_code`.
3. **Never a full address.** The area is enough. The house number is behind the link.
4. **No external URLs.** Enforced by the `link` check constraint.
5. **Never bank account digits.** Not even the last four. The account is behind the link.

Amounts are fine — *₹48,200* — the way a bank app shows them. If the client wants them
hidden, it is a copy change.

---

## Sending the push

After the transaction commits, never inside it: an HTTP call cannot roll back, and a
slow response from Expo would hold a database transaction open for its duration.

**One sender: a sweep every 15 seconds** (`push.service.ts`), started in `main.ts` in
production only, so a laptop never pushes to a real phone. A tick while the last sweep
still runs is skipped; a sweep that throws is logged and the timer keeps going. On
SIGTERM, shutdown waits for the sweep in progress before it closes the pool. There is
no immediate push from the request: a notification goes out at most 15 seconds after
its event commits, and a request never waits on Expo.

Every API instance runs the sweep. Each sweep (`push.repository.ts`):

1. **Gives up on what is too late.** Anything `pending` created over an hour ago, or
   `sending` with its lease run out, is marked `failed`; a sender still at work
   finishes its own rows. *"Your order is on the way"* arriving four hours after it
   was delivered is worse than nothing. On the first production run this fails the whole
   old backlog, so turning push on never sends old news.
2. **Claims rows in one statement**, so two instances never take the same row:

```sql
UPDATE notifications.notifications
   SET push_status = 'sending', push_attempts = push_attempts + 1, updated_at = now()
 WHERE id IN (
   SELECT id FROM notifications.notifications
    WHERE created_at > now() - interval '1 hour' AND push_attempts < 3
      AND ((push_status = 'pending' AND (push_attempts = 0 OR updated_at < now() - interval '1 minute'))
        OR (push_status = 'sending' AND updated_at < now() - interval '2 minutes'))
    ORDER BY created_at LIMIT 100
    FOR UPDATE SKIP LOCKED)
RETURNING id, user_id, title, body, link, push_attempts
```

   - A retry waits at least a minute, so a short Expo outage does not use up all three
     attempts.
   - A `sending` row untouched for two minutes is a lease whose sender died (a deploy, a
     crash), and is claimed again. A third attempt that dies that way is failed.
   - `notifications_push_pending_idx` covers it.

3. **Looks up the batch's phones in one query**, and sends one message per phone:
   exactly `{ to, title, body, data: { link }, sound: 'default', channelId: 'default' }`.
   Without `sound`, iOS shows the push silently; `channelId` matches the Android channel
   the app creates.

Each row then ends as:

| Outcome | `push_status` |
|---|---|
| The account has no phone | `no_device` |
| At least one phone's ticket is `ok` | `sent` |
| Every phone answered `DeviceNotRegistered` | `no_device` |
| A phone's request failed, timed out or answered non-2xx; or no ticket is `ok` and one is another error (`MessageRateExceeded`, `InvalidCredentials`, …) | `pending`, or `failed` on the third attempt |

A `DeviceNotRegistered` ticket deletes that phone's `devices` row whatever happens to
the notification: the app was uninstalled. Other error codes are logged, without the
token, so `InvalidCredentials` (FCM or APNs keys missing in EAS) shows up. A row is
finished only if this sweep still holds it. Every row is finished before dead phones are
deleted, and a failed write is logged rather than ending the sweep, so a push Expo
already took is not left in `sending` to be claimed and sent again. Database errors are
logged without their parameters, which hold tokens.

**Plain `fetch` to `https://exp.host/--/api/v2/push/send`.** No `expo-server-sdk` on the
backend: it is a dependency for one POST. At most 100 messages per request, with a
10-second timeout; Expo answers one ticket per message, in order. A failed request only
makes its own messages unknown: the others keep their tickets. Expo refuses a request
whose tokens belong to more than one Expo project (`PUSH_TOO_MANY_EXPERIENCE_IDS`), so
the sender splits it by project, as Expo's answer lists, and sends each part on its own;
one stray token never sinks everyone else's push.

**Push receipts are not in v1.** Expo can report final delivery about 15 minutes later
through a second endpoint; the immediate ticket already catches `DeviceNotRegistered`,
which is the case that matters. Add receipts if `sent` and "I never got it" start
disagreeing.

---

## The API

Contract-first, as always: `packages/contracts/openapi.yaml`, then `pnpm gen:contracts`.

| | |
|---|---|
| `GET /v1/notifications?before=<cursor>&limit=30` | The inbox, newest first. Keyset pagination on `(created_at, id)`, not offset — the list grows at the top while people page through it |
| `GET /v1/notifications/unread-count` | `{ count }`, for the badge |
| `POST /v1/notifications/read` | `{ ids: [...] }` or `{ all: true }`. Always `AND user_id = <caller>` — marking somebody else's notification read is a write to their account |
| `PUT /v1/notifications/devices` | `{ token, platform }`. Upsert on `token`, so a token another account held moves to the caller. An account keeps its 10 most recently seen phones |
| `DELETE /v1/notifications/devices` | `{ token }`. On sign-out. Only if the caller owns it; otherwise still a 204, so the answer says nothing about other accounts |

**The token goes in the JSON body, never the path.** Request paths are logged, and
anyone holding a token can push to that phone. The contract's token pattern
(`^ExponentPushToken\[[^\]]+\]$`, at most 200 characters) is stricter than the
table's CHECK, so a bad token is a 400 and never a database error, whose log line
would carry the row.

**Sign-out must delete the token, and in this order:** the app sends
`DELETE /v1/notifications/devices` first, then `POST /v1/auth/logout`. After logout
the session is gone and the DELETE would get a 401.

**Known limit.** If that DELETE fails (no signal, say), the phone keeps receiving the
previous account's pushes. It stops when someone else signs in on the phone (their
registration moves the token) or when Expo reports the token dead.

**No websockets, no polling timer.** The app refreshes the badge on foreground and when
a push arrives; the website on navigation. People are on mobile data.

---

## The app side

`expo-notifications`. **A new dependency — the project rules say ask first.**

- **Ask for permission after the first order, not on first launch.** *"Get updates
  about this order?"* at the moment it is obviously useful gets a yes; a prompt on
  first open, before anybody knows what the app is, gets a no that is permanent.
- **Android 13 and later need the runtime permission** — `POST_NOTIFICATIONS`.
  `expo-notifications` handles the prompt; handle the refusal.
- **Push does not work in Expo Go on Android.** It needs a development build — which is
  the same EAS setup the driver app's Phase 2 needs (`docs/driver-app/README.md`). Do
  that once; both features use it.
- **Android push needs FCM credentials uploaded to EAS.** Done on 28 December 2026, from
  a Firebase project in the company's Google account. Apple's push key is there too.

---

## Not in v1 — and what would bring each one in

| | Add it when |
|---|---|
| **WhatsApp** | The client decides it is a channel. Probably the most valuable one for buyers in India. A second set of status columns on the same row |
| **Driver "new job" alerts** | The driver app exists. Fan-out on `markPaid`, one row per active driver |
| **"Your payment is released" at release time** | A seller asks. Covered for now by telling them the date at delivery |
| **Translations** | The app is translated. Switch to `kind` + `params`, rendered on read |
| **Retention** | The table passes a million rows, or the client sets a policy. Then: delete read rows older than 180 days |
| **Mute a kind** | The first person complains |
| **Web push** | Never, probably. The website inbox covers it |

---

## Open questions for the client

1. **The WhatsApp checkbox is lying today.** The profile page says *"Send me order
   updates on WhatsApp"*, defaulted **on** for every user, and nothing sends WhatsApp.
   Either it becomes a real channel — MSG91 does WhatsApp, with template approval like
   DLT — or the checkbox comes off the page until it is. Not both, and not neither.
2. **Who owns the Firebase project for Android push?** Answered on 28 December 2026: the
   company's Google account.
3. **Amounts on the lock screen** — fine, the bank-app norm, or hidden?

---

## The order of work

| | | Roughly |
|---|---|---|
| **1** | The two tables, the migration, `NotificationsService.record(tx, …)` | half a day |
| **2** | Write the nine events. Wrap `dispatch` and `deliver` in transactions | 1 day |
| **3** | The read API, and an inbox and badge on the website | 1 day |
| **4** | Push: devices endpoints, the sender, the sweeper. All testable without a phone | 1 day |
| **5** | The app: `expo-notifications`, the permission moment, the inbox screen, link handling | 1–2 days, after the EAS development build exists |

Steps 1–4 are worth shipping on their own. An inbox on the website with nothing on the
phone is still the first time anybody is told their order moved.

## Definition of done

- [ ] A rolled-back delivery leaves no notification behind
- [ ] A duplicate Razorpay webhook produces one *Order confirmed*, not two
- [ ] An order from the platform's own stock does not try to notify a seller who does
      not exist
- [ ] A failed push does not fail the request that caused it
- [ ] The same row is never pushed twice, by the request and the sweeper together
- [ ] A token registered by a second account is no longer the first account's
- [ ] Signing out removes the device token
- [ ] No notification body contains a phone number or its order's delivery code
- [ ] Marking read only ever touches the caller's own rows
- [ ] The inbox ships four states: loading, empty, error, populated
- [ ] `pnpm lint` and `pnpm test` clean
