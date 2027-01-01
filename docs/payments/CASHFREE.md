# Cashfree Payment Gateway

What we use from Cashfree PG, read from Cashfree's own docs on 9 December 2026.
Each section links the page it came from. Re-read those pages before changing
the integration: Cashfree versions its API by date and the details move.

## Environments and authentication

[API reference: Create Order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/create)

|            | Base URL                          |
| ---------- | --------------------------------- |
| Sandbox    | `https://sandbox.cashfree.com/pg` |
| Production | `https://api.cashfree.com/pg`     |

Every call sends:

- `x-client-id` and `x-client-secret`, the App ID and Secret Key from the merchant dashboard;
- `x-api-version: 2026-01-01`, the version the docs show by default (format `YYYY-MM-DD`, required);
- optionally `x-request-id`, which Cashfree support can trace, and `x-idempotency-key` for safe retries.

The client secret never reaches the browser. The browser only ever holds a
`payment_session_id`.

## Create an order

`POST /orders`

| Field                             | Rule                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `order_id`                        | Ours. 3–45 characters, letters, digits, `_` and `-` only. **Must be unique for every Create Order request**, so a second attempt needs a new id. |
| `order_amount`                    | **Rupees**, a number with up to two decimals (`10.15` is ₹10 and 15 paise). Minimum 1. We store paise, so this is `totalPaise / 100`.            |
| `order_currency`                  | `INR`                                                                                                                                            |
| `customer_details.customer_id`    | Required. Alphanumeric, 3–50 characters.                                                                                                         |
| `customer_details.customer_phone` | Required. 10 digits (a `+` prefix for international numbers).                                                                                    |
| `order_meta.return_url`           | Where a redirect checkout sends the buyer afterwards.                                                                                            |
| `order_expiry_time`               | Optional ISO 8601 time; after it the order is `EXPIRED`.                                                                                         |

The response carries `cf_order_id`, `order_id`, `order_status` and the
`payment_session_id` the browser checkout needs.

`order_status` is one of `ACTIVE` (no successful payment yet), `PAID`,
`EXPIRED`, `TERMINATED` or `TERMINATION_REQUESTED`.

`GET /orders/{order_id}` returns the same entity, so an `ACTIVE` order's
session can be fetched again rather than opening a second order.

We set `order_expiry_time` 30 minutes ahead, so a payment window the buyer
walked away from closes itself. The docs give no minimum or maximum.

## Terminate an order

[API reference: Terminate Order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/terminate)

`PATCH /orders/{order_id}` with `{"order_status": "TERMINATED"}` returns the
order. Its `order_status` is `TERMINATED` once it is over, or
`TERMINATION_REQUESTED` while Cashfree is still working on it. The docs warn
that an order with a payment that has just succeeded may not terminate at
all, and they name no specific error for a paid order.

So cancelling an order with a Cashfree order open:

- treats only `TERMINATED` or `EXPIRED` as over, and anything else as a
  payment still in progress (the cancel is refused, to try again later);
- asks Cashfree on a refused terminate (a 4xx) what the order is, rather
  than guessing;
- still looks up the order's payments after it ends: a successful one is
  recorded instead of cancelling, and one still in progress (a UPI request
  not yet approved) refuses the cancel, like a payment still being made.

A payment that lands on an order we already cancelled is not recorded against
it. It is **held** in `orders.unapplied_payments`, once per Cashfree payment,
and so are three other payments no order can take: one paid on an earlier
"Pay" attempt since replaced, one for a different amount from the order total,
and a second payment on an order already paid. For each:

- the buyer is told once (`payment_unapplied`) that it will be refunded, and
  confirm answers `PAYMENT_UNAPPLIED` instead of a mismatch;
- it is logged at error level once, when first held;
- staff refund it from the admin console's **Payments to refund**, which sends
  the whole amount back through **the Cashfree order it was paid on** (refund
  ids `rfu<payment id>a<attempt>`), or resolve it with a note if it was
  handled another way;
- the refund settles through the same webhook and a reconciler, and the buyer
  is told when it is made (`order_refunded`). The seller never is.

The payment reconciler also asks Cashfree about orders cancelled in the last
3 days, so a payment whose webhook was lost is still found.

Not automatic yet: whether Cashfree refunds a payment on a TERMINATED order,
and allows two successful payments on one order, are to be checked in the
sandbox first (production-audit follow-up, "payment after cancel").

## Look up payments for an order

[API reference: Get Payments for an Order](https://www.cashfree.com/docs/api-reference/payments/latest/payments/get-payments-for-an-order)

`GET /orders/{order_id}/payments` returns a list of payments. The fields we
read:

- `cf_payment_id`: Cashfree's payment id. A string in current versions; older
  webhook versions send it as a number, so we always store `String(value)`.
- `payment_status`: `SUCCESS`, `NOT_ATTEMPTED`, `FAILED`, `USER_DROPPED`,
  `VOID`, `CANCELLED` or `PENDING`.
- `payment_amount`: rupees, like `order_amount`.

This is how the server checks a payment the browser says succeeded: it asks
Cashfree, it does not trust a signature handed over by the browser.

## Webhooks

[Payment webhooks](https://www.cashfree.com/docs/api-reference/payments/latest/payments/webhooks),
[Payloads and signatures](https://www.cashfree.com/docs/api-reference/webhooks/payloads-and-signatures),
[Security checklist](https://www.cashfree.com/docs/payments/online/webhooks/security-checklist)

Registered in the merchant dashboard under **Payment Gateway → Developers →
Webhooks**, separately for sandbox and production.

**Signature.** Headers `x-webhook-signature` and `x-webhook-timestamp`:

```text
signedPayload     = x-webhook-timestamp + rawBody
expectedSignature = Base64(HMAC-SHA256(signedPayload, clientSecret))
```

- The key is the **client secret**. There is no separate webhook secret.
- It must be computed over the raw body bytes. Parsing and re-serialising the
  JSON changes numbers such as `170.00` and breaks the check.
- After rotating the secret, Cashfree keeps signing in-flight webhooks with the
  old one for a while.

**Events** (field `type`): `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`,
`PAYMENT_USER_DROPPED_WEBHOOK`, `PAYMENT_CHARGES_WEBHOOK`. Refunds send
`REFUND_STATUS_WEBHOOK`.

The fields we read from a payment webhook:

| Value          | Path                          |
| -------------- | ----------------------------- |
| Our order id   | `data.order.order_id`         |
| Payment id     | `data.payment.cf_payment_id`  |
| Status         | `data.payment.payment_status` |
| Amount, rupees | `data.payment.payment_amount` |

**Delivery** is at least once. Retries happen on anything but a 200; the
default policy retries three times at 2, 10 and 30 minutes, and the dashboard
allows up to 10. From webhook version `2025-01-01` each delivery carries an
`x-idempotency-key`. Our handler is idempotent on the payment id anyway.

**Source addresses**, for a firewall rule if one is ever added:
production `52.66.101.190`, `3.109.102.144`, `18.60.134.245`, `18.60.183.142`;
sandbox `52.66.25.127`, `15.206.45.168`.

## Refunds

[API reference: Create Refund](https://www.cashfree.com/docs/api-reference/payments/latest/refunds/create)

`POST /orders/{order_id}/refunds` with `refund_amount` (rupees, at most the
payment), `refund_id` (ours, 3–40 characters, alphanumeric), an optional
`refund_note` and `refund_speed` (`STANDARD` by default, or `INSTANT`). In
sandbox, a `refund_note` of `SUCCESS`, `FAILED`, `PENDING` or `ACTIVE`
simulates that outcome.

Look one up with `GET /orders/{order_id}/refunds/{refund_id}`. Statuses:
`SUCCESS`, `PENDING`, `PENDING_APPROVAL`, `ONHOLD`, `CANCELLED`, `REJECTED`.

### How we use it

- Only an admin refunds, from the ledger (`POST /v1/admin/orders/{code}/refunds`),
  with an amount in paise and a reason. Every attempt is written to the audit log.
- The refund row is written **before** Cashfree is called, inside a transaction
  that locks the order row. Pending and succeeded refunds together can never pass
  what was paid, even when two admins click at once. Failed refunds don't count.
- The admin form picks the `refund_id` once per refund and sends it with the
  request; we store it before calling Cashfree. A retry with the same id returns
  the refund already opened (asking Cashfree again with that id only while it is
  pending, which gets a 409 if it exists), never a second one. The same id for
  another order or amount is refused.
- Settling a refund locks its order first, so refunds on one order settle one
  at a time and the order is marked refunded even when two finish together.
- A 4xx from Cashfree (other than 409) fails the refund at once. A 409, 5xx or
  timeout leaves it pending: we don't know, so we don't guess.
- A pending refund is settled by the signed `REFUND_STATUS_WEBHOOK` (same
  signature as payments), or by the reconciler, which looks up refunds pending
  over 10 minutes every 10 minutes. A lookup 404 fails the refund. A refund only
  moves out of pending once; later answers are ignored.
- The order becomes `refunded` when succeeded refunds equal the order total,
  and `cancelled` too if it was never delivered. A partial refund leaves it
  `paid`.
- A succeeded refund on a seller's order writes a negative `refund` entry to
  the seller's ledger: their share, pro rata (DECISIONS.md, 10 Dec). Payout
  balances and the due list are net of refunds.
- **Dashboard setup:** the webhook endpoint must have refund events switched on,
  or refunds settle only through the reconciler.
- Not built: buyer-initiated refunds, automatic refunds on cancel, Payouts.

## Web checkout

[Web integration](https://www.cashfree.com/docs/payments/online/web/redirect)

The SDK is a script, `https://sdk.cashfree.com/js/v3/cashfree.js`, or the npm
package `@cashfreepayments/cashfree-js`. We load the script, as we did
Razorpay's, so no dependency is added.

```js
const cashfree = Cashfree({ mode: 'sandbox' }); // or 'production'
cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' }).then((result) => {
  // result.error: the buyer closed the popup, or the payment failed
  // result.redirect: the popup could not open; the buyer goes to return_url
  // result.paymentDetails: the payment finished; ask the server for the outcome
});
```

`redirectTarget` is `_self` (the default), `_blank`, `_top`, `_modal` (a popup
on the page) or a DOM element for an inline checkout.

`result.paymentDetails` only says the popup finished. It is not proof of
payment: the page then asks our API, and the API asks Cashfree.

## Subscriptions (paid membership)

[Introduction](https://www.cashfree.com/docs/payments/subscription/introduction),
[Create a subscription](https://www.cashfree.com/docs/payments/subscription/create),
[Webhooks](https://www.cashfree.com/docs/payments/subscription/webhooks),
[Webhook signature](https://www.cashfree.com/docs/payments/subscription/webhook-signature),
[Manage](https://www.cashfree.com/docs/payments/subscription/manage),
read on 19 December 2026. Built, and **dark**: nothing can be bought until an
admin ticks "Charge for membership" (`premium.settings.is_billing_enabled`,
off by default), because launch is free.

How it works (`modules/billing`, `payments/cashfree-subscriptions.ts`):

- One plan per price, `bnb_monthly_<paise>` (`POST /plans`, PERIODIC, monthly).
  A changed price is a new plan; members keep the one they agreed to.
- `POST /v1/membership/subscribe` reads the price on the server, opens
  `POST /subscriptions` and returns only the `subscription_session_id`. The
  browser opens `cashfree.subscriptionsCheckout`.
- Cashfree charges each month itself. We never raise a charge.
- **State comes only from Cashfree.** A webhook (`SUBSCRIPTION_*`, same route
  and signature check as payments) only names the subscription; the server then
  does `GET /subscriptions/{id}` and records what that says
  (`BillingService.applyGatewayState`, the one writer). The member's return from
  the checkout does the same. A reconciler asks about subscriptions nobody has
  heard of for a while (settling: 10 minutes, active: 6 hours).
- Active, or cancelled with the paid-to date still ahead, is a member
  (`BillingRepository.entitledAmong`, one query for any number of people). A
  member's monthly reveal allowance is `premium.settings.member_monthly_reveals`.
- Cancelling calls the manage endpoint; they stay members to the date they paid
  to. A live membership blocks deleting the account until it is cancelled.
- We keep no payment history of our own: Cashfree's dashboard has the charges.

**Not confirmed in Cashfree's docs, to settle in the sandbox before charging
anyone.** Each is one place in `cashfree-subscriptions.ts` (or the SDK call in
`cashfree-checkout.ts`):

1. Plan and charge amounts are sent in rupees, like orders. The docs never say.
2. `x-api-version`: subscription pages show `2025-01-01`, `2025-08-01` and
   `2026-01-01`. We send the same `2026-01-01` as orders.
3. The cancel call (`POST /subscriptions/{id}/manage` with `action: CANCEL`) is
   guessed from the docs' "Cancel, Pause, Activate, Change plan" actions.
4. Whether the subscription webhook is signed with the client secret like
   payments, and whether it is a separate dashboard setting from the payment
   webhook (point both at the same URL if so).
5. `customer_details` is sent with a phone only; the docs' example has name and
   email, so Cashfree may require them.
6. `redirectTarget: '_self'` for `subscriptionsCheckout`; the docs show `_blank`.
7. The field carrying the next charge date, `next_schedule_date`, on
   `GET /subscriptions/{id}`. Without it a member is active but `renewsAt` is
   empty.
8. Whether Subscriptions has to be switched on for the merchant account.

**Sandbox run (with your own sandbox keys, on a throwaway local database):**
set `CASHFREE_ENV=sandbox`, tick "Charge for membership" in the admin console,
sign in, press "Become a member", authorise with Cashfree's test UPI, and watch
the API log for the `SUBSCRIPTION_*` webhook. Then check the member row went
`active`, cancel it, and check it went `cancelled` and stayed a member. Fix
whichever of the eight above disagrees.

**Before turning charging on in production:** the Terms must cover renewals and
cancellation (DECISIONS 15 Dec), the accountant must say how subscription GST is
invoiced, Subscriptions must be active on the merchant account, and the
dashboard webhook needs the subscription events switched on
(`SUBSCRIPTION_STATUS_CHANGED`, `SUBSCRIPTION_AUTH_STATUS`,
`SUBSCRIPTION_PAYMENT_SUCCESS`, `SUBSCRIPTION_PAYMENT_FAILED`,
`SUBSCRIPTION_PAYMENT_CANCELLED`). Android and iPhone are not built: iOS must sell
through Apple (DECISIONS 9 Dec) and so must not show the button. Android must use
Google Play Billing, with Cashfree allowed only beside it in India (DECISIONS
19 Dec, apps/mobile/DESIGN.md).

### Owner plan

A second plan on the same machinery: an owner (anyone who posts a listing or a business) pays so that people who ask for their number do not spend one of their monthly reveals. The number is still given only by the authenticated reveal, never in a listing response.

- Same routes with `?plan=owner` on `/v1/membership`, `/subscribe` and `/cancel`. One open owner subscription per person, beside a viewer one if they have both.
- Cashfree plan id `bnb_owner_monthly_<paise>`; price is `premium.settings.owner_price_paise`, on sale only when an admin ticks "Charge owners for the owner plan" (`is_owner_billing_enabled`, off by default).
- Reveals read it per reveal (`billing` answers `isMember(ownerUserId, 'owner')`), recorded with `contact_reveals.is_free` so it is not counted against the asker's allowance.
- Sandbox: after the viewer run above, repeat it with `plan=owner` as a second account, then as a third account reveal that owner's listing past the monthly allowance and confirm it still opens and `is_free` is true.
- The same eight UNVERIFIED items apply; nothing new is assumed.

## Going live

Our own checklist, not copied from a Cashfree page. Steps 1–5 can all happen
before launch: until the head admin turns on **Admin → Online ordering**, the
server lets only admins place or pay for orders.

1. **The client finishes merchant KYC.** Cashfree's reviewers read the live
   site, so it needs first: the real domain, the legal entity's name, the
   registered address, the grievance officer, a support phone someone answers,
   and refund/cancellation and shipping/delivery policy pages. Cashfree then
   issues production keys.
2. **Set on the API service (Railway):**
   - `CASHFREE_CLIENT_ID` and `CASHFREE_CLIENT_SECRET`, the production App ID
     and Secret Key. Keep a copy of the secret in the team password manager:
     it also signs the webhooks.
   - `CASHFREE_ENV=production`, spelt exactly. Anything else switches Cashfree
     off, and sandbox keys are refused on the live server.
   - `WEB_ORIGIN`, the website's https address, so a buyer sent to Cashfree's
     page comes back to their orders (`/account/orders`).
   - After the deploy, the API log says `Cashfree payments are on` with
     `mode: production`. `Cashfree is switched OFF` names what is wrong.
3. **In the Cashfree dashboard (production):**
   - Payment Gateway → Developers → Webhooks: add
     `https://<api domain>/v1/payments/cashfree/webhook` with **payment and
     refund events** switched on, and send the test event. Without refund
     events, refunds settle only through the 10-minute reconciler.
   - Whitelist the website's domain for checkout. Confirm the menu on
     Cashfree's current docs; a domain that is not whitelisted fails only in
     production.
4. **Alerts.** Set up the Railway log drain and an alert on error lines
   ([logs.md](../engineering/runbooks/logs.md)), so a payment held for refund
   or a failing reconciler reaches someone.
5. **One real payment, by an admin.** Signed in as an admin, the live site
   shows the cart and checkout even while ordering is off (buyers still see
   enquiries only). Place a small order, pay it, and watch the browser console for anything Cashfree's
   checkout loads that the CSP blocks. Check it shows as paid, then refund it
   from the ledger and check the refund settles. While you are there, run the
   two checks still open from sandbox: a payment on an order after it was
   cancelled, and two successful payments on one order.
6. **Launch.** Admin → Online ordering → Turn ordering on. Set the commission
   rate of every shop it names first, or those shops disappear. The website
   follows with no deploy: the cart on the next page load, the shelves within
   about 90 seconds. The app needs `EXPO_PUBLIC_MATERIALS_ORDERING=true`
   in its next build.
