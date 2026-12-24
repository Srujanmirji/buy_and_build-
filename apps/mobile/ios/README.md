# iOS

**Not started, on purpose.** Android ships first — see
[DECISIONS.md](../../../docs/architecture/DECISIONS.md).

This folder exists so the iOS-specific facts are written down before they are
needed, not discovered during a submission.

**No app code lives here.** Every screen is written once in `../src/` and runs
on both platforms. This folder is native build output Expo generates from
`../app.json` — see
[ARCHITECTURE.md](../ARCHITECTURE.md#the-android-and-ios-folders).

---

## Whose account

**The client's**, for the same reasons as Android — see
[android/README.md](../android/README.md#whose-account). It matters more here,
not less: Apple's In-App Purchase rules mean any membership sold inside the iOS
app is collected by Apple and paid to the account holder. That must be the
business.

The client enrols; the developer is added in App Store Connect as Admin or App
Manager.

## What it costs to start

| | |
| --- | --- |
| Apple Developer Program | **$99/year**, recurring — not one-time like Google's $25 |
| Enrolment time | days, longer for an organisation |
| Organisation enrolment | needs a **D-U-N-S number** and a legal entity |
| Build machine | a Mac, or EAS Build's hosted macOS |

Enrolling as the company rather than a person is the right call for the same
reason as Android: the app belongs to the business, not to whoever signed up.

---

## The rule that will surprise you

**Apple requires Sign in with Apple** in any app that offers third-party or
phone-number sign-in. Buy & Build signs in with a phone number and an OTP, so
this applies.

The Play Store has no equivalent rule. That is why shipping Android first
keeps this parked — but it is not optional for iOS, and an app submitted
without it is rejected. Budget for it before the first submission rather than
after the first rejection.

## Other differences worth knowing early

- **Review takes days**, and a rejection restarts the clock. Google's review is
  usually hours.
- **Push notifications** need an APNs key and an explicit permission prompt.
  Android grants far more by default.
- **Privacy nutrition labels** must accurately declare what is collected — the
  app handles phone numbers, addresses and order history.
- **Payments**: Razorpay for physical goods is fine. Apple's 30% applies to
  digital content and in-app subscriptions. If premium membership is ever sold
  inside the iOS app, that is In-App Purchase territory and needs checking
  before it is built, not after.

---

## Building for the store

From a clean copy on a Mac with Xcode, after the same install and the same
`EXPO_PUBLIC_*` exports as [Android](../android/README.md#building):

```bash
cd apps/mobile
npx expo prebuild -p ios --clean
open ios/BuyNBuild.xcworkspace
```

In Xcode, choose the company's team under **Signing & Capabilities**, the device
**Any iOS Device**, then **Product → Archive → Distribute App → App Store
Connect**. Xcode makes and keeps the certificate and profile for that team.
Raise `ios.buildNumber` in `../app.json` for every upload. Restore
`apps/mobile/package.json` and any deleted README afterwards. Membership
purchases also need `EXPO_PUBLIC_IAP_PRODUCT_VIEWER` and
`EXPO_PUBLIC_IAP_PRODUCT_OWNER`, the product ids from App Store Connect.

This store upload **has not been done yet** from these notes.

---

## When Android is live

1. Enrol in the Apple Developer Program as the organisation
2. Implement Sign in with Apple
3. `eas build --platform ios --profile preview`, distribute through TestFlight
4. Complete the App Store listing and privacy labels
5. Submit

Steps 3 to 5 need no new screens. The app is already written.
