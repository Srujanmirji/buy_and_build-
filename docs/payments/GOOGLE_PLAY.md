# Google Play Billing (Premium on Android)

Built dark and not run against Google yet. Why Play and not Cashfree on Android: `docs/architecture/DECISIONS.md`, 2026-12-19. Code: `apps/api/src/modules/payments/google-play.ts`, `billing/billing.service.ts` (`verifyPlay`, `applyPlayState`), `billing/play-webhook.routes.ts`.

## How it works

1. The Android app (not built yet) buys the subscription from Google Play and sets `obfuscatedExternalAccountId` to the member's own user id.
2. The app sends the purchase token to `POST /v1/membership/play/verify` `{ purchaseToken, plan }`. The server asks Google (`purchases.subscriptionsv2.get`) and believes nothing in the request. It must be this app's product for that plan, for this account, priced in rupees.
3. It is stored in `billing.subscriptions` with `gateway = 'play'`, the token as `gateway_subscription_id`, and then acknowledged (Google refunds what is not acknowledged).
4. Google's real-time notification arrives as a Pub/Sub push at `/v1/payments/google-play/webhook`. It only names a token; the server asks Google again. The reconciler also re-asks for stale rows.
5. A Play subscription is cancelled in Google Play. `POST /membership/cancel` answers 409 `MANAGED_BY_GOOGLE_PLAY`.

## Steps for the owner

- Done: the Play Console developer (organisation) account, and the app `in.buynbuild.app`.
- A Google payments merchant account for the company, with its bank and tax details. Play Console keeps Subscriptions locked until it exists.
- Two subscription products, one for the viewer plan and one for the owner plan, priced in INR in Play Console. Play sets the Android price; the admin price is for the web.
- Google Cloud: a service account with access to the Play Developer API, granted in Play Console (API access). Its JSON key goes in the server environment only.
- A Pub/Sub topic, real-time developer notifications pointed at it, and a **push** subscription to `/v1/payments/google-play/webhook` with OIDC authentication (a service account and an audience).
- Set, on the server only: `GOOGLE_PLAY_PACKAGE_NAME`, `GOOGLE_PLAY_PRODUCT_VIEWER`, `GOOGLE_PLAY_PRODUCT_OWNER`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `GOOGLE_PLAY_PUSH_AUDIENCE`, `GOOGLE_PLAY_PUSH_EMAIL`. Any of the first four missing switches Play off. Without the last two, pushes are refused (503) but verify still works and the reconciler keeps rows current.
- Then switch charging on in the admin settings (the same switches as Cashfree), and test with a licence-test account.

## Read in Google's docs (19 Dec 2026)

`purchases.subscriptionsv2.get` path and response fields (`subscriptionState`, `lineItems[].expiryTime`, `productId`, `autoRenewingPlan.recurringPrice`, `externalAccountIdentifiers.obfuscatedExternalAccountId`, `acknowledgementState`, `testPurchase`). That a real-time notification only says the state changed and the Developer API must be called for the full state. That Pub/Sub can push to a URL.

## UNVERIFIED (each is one function in `google-play.ts`; a test purchase that disagrees is a one-place change)

- The acknowledge endpoint path (`purchases.subscriptions.acknowledge`) and the exact refund deadline (about three days).
- The Pub/Sub push token: that it is a Google-signed RS256 JWT with `iss` accounts.google.com, `aud` the configured audience, `email` the push service account and `email_verified` true, and that Google's keys are at `https://www.googleapis.com/oauth2/v3/certs`.
- That `recurringPrice.units`/`nanos` is exact paise in INR for our products, and how a price change in progress appears.
- How `SUBSCRIPTION_STATE_PAUSED` and `IN_GRACE_PERIOD` should treat access (now: paused is on hold, grace period keeps access).
- Whether `obfuscatedExternalAccountId` is returned unchanged for a user id (a UUID, not personal data).
- Anything about alternative billing in India.

## The app side

`apps/mobile/src/features/premium/` (DESIGN.md log, 2026-12-19). The app buys with Play Billing through `expo-iap`, sets `obfuscatedAccountId` to the member's user id, sends the **purchase token** to `/membership/play/verify`, and finishes the purchase only after the server says yes (the server acknowledges it too). The first base plan offer of the product is the one bought. Set `EXPO_PUBLIC_IAP_PRODUCT_VIEWER` and `EXPO_PUBLIC_IAP_PRODUCT_OWNER`. Needs a development build.

