# Apple in-app purchase (Premium on iOS)

Built dark and not run against Apple yet. Why Apple and not Cashfree on iOS: App Review 3.1.1 (`apps/mobile/IOS.md`, task 3.2). Code: `apps/api/src/modules/payments/apple-iap.ts`, `billing/store-adapters.ts`, `billing/apple-webhook.routes.ts`.

## How it works

1. The iOS app (not built yet) buys the subscription with StoreKit 2 and sets the purchase's **app account token** to the member's own user id (a UUID, as Apple requires).
2. It sends the transaction's `originalTransactionId` to `POST /v1/membership/apple/verify` `{ originalTransactionId, plan }`. Restore Purchases sends the same call. The server asks Apple (`GET /inApps/v1/subscriptions/{id}`, production first, then the sandbox) and believes nothing in the request: bundle id, product for the plan, auto-renewable type, rupee price and the account token must all match this user.
3. It is stored in `billing.subscriptions` with `gateway = 'apple'`, the original transaction id as `gateway_subscription_id`. Same single writer, entitlement, deletion blocker and reconciler as Cashfree and Play.
4. Apple's notification (V2) arrives at `POST /v1/payments/apple/webhook` as `{ signedPayload }`. Only the original transaction id is taken from it (and only for our bundle id); the server asks Apple again, and only for a subscription it already holds. Test notifications are acknowledged and ignored.
5. An App Store subscription is cancelled in the member's Apple ID settings. `POST /membership/cancel` answers 409 `MANAGED_BY_APPLE`.

Status map: 1 active, 4 billing grace period → active; 3 billing retry → on hold; 2 expired, 5 revoked/refunded → expired; active with renewal switched off → cancelled (paid to the end date). Anything else changes nothing.

## Why the signatures are not checked

Apple signs every transaction (JWS with an `x5c` chain to its root). We only ever act on what Apple returns to our own authenticated call over TLS, and a notification is only a pointer, so no chain check or embedded root certificate is needed. If a notification's contents were ever acted on directly, that check must be added first.

## Sandbox on the live server

App Review and TestFlight buy in the sandbox against the production app, so sandbox transactions verify and are recorded like real ones. A TestFlight tester can therefore get a free membership. If that matters, reject `environment = Sandbox` in `appleAdapter` once the app is approved.

## Steps for the owner (nothing here is done)

- Paid Apple Developer Program account, the app created with its bundle id.
- In App Store Connect: a subscription group (put the two plans in **separate** groups) and two auto-renewable products, viewer and owner, priced in INR. Apple sets the iOS price; the admin price applies to the web.
- App Store Connect → Users and Access → Integrations → In-App Purchase: create a key. Note the key id and issuer id; the `.p8` is downloaded once.
- App Store Server Notifications V2: set the production and the sandbox URL to `https://<api>/v1/payments/apple/webhook`.
- Set, on the server only: `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_PRIVATE_KEY` (the .p8 text), `APPLE_IAP_BUNDLE_ID`, `APPLE_IAP_PRODUCT_VIEWER`, `APPLE_IAP_PRODUCT_OWNER`. Any missing = Apple is off.
- Then switch charging on in the admin settings and test with a sandbox tester.

## Read in Apple's docs (19 Dec 2026)

Get All Subscription Statuses (path, hosts, `status` values); Generating JSON Web Tokens for API requests (ES256, `kid`, `iss`, `iat`, `exp` ≤ 60 min, `aud = appstoreconnect-v1`, `bid`); JWSTransactionDecodedPayload (`appAccountToken`, `bundleId`, `expiresDate` ms, `originalTransactionId`, `productId`, `price` ×1000, `currency`, `type`, `environment`, `revocationDate`); Responding to App Store Server Notifications (200–206 acknowledges, retries).

## UNVERIFIED (each is one function in `apple-iap.ts`; a sandbox purchase that disagrees is a one-place change)

- The exact shape of `data[].lastTransactions[]` and that `signedRenewalInfo.autoRenewStatus` is 1/0.
- That production answers 404 for a sandbox transaction (what triggers the sandbox fallback).
- The value of `type` for our products (`Auto-Renewable Subscription`).
- That `price`/`currency` is present on every transaction, and `price/10` is exact paise in INR.
- The notification body's field names (`data.bundleId`, `data.signedTransactionInfo`, `data.signedRenewalInfo`), and rate limits.
- How a plan change inside one subscription group appears (hence separate groups), and refund timing for status 5.

## The app side

`apps/mobile/src/features/premium/` (DESIGN.md log, 2026-12-19). The app buys with StoreKit 2 through `expo-iap`, sets the account token to the member's user id, sends the **original transaction id** to `/membership/apple/verify`, and finishes the transaction only after the server says yes. Restore purchases is on the Premium screen. Set `EXPO_PUBLIC_IAP_PRODUCT_VIEWER` and `EXPO_PUBLIC_IAP_PRODUCT_OWNER` to the two product ids (the same ids may be used on Google Play). Needs a development build, not Expo Go.

