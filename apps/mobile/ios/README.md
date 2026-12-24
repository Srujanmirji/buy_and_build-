# iOS

The iPhone app is released together with the Android app (decided 24 December
2026). The same code in `../src/` runs on both. The bundle id is
`in.buynbuild.app`. What to type into App Store Connect is in
[docs/store](../../../docs/store/README.md).

**No app code lives here.** Every screen is written once in `../src/` and runs
on both platforms. This folder is native build output Expo generates from
`../app.json` — see
[ARCHITECTURE.md](../ARCHITECTURE.md#the-android-and-ios-folders).

---

## Whose account

**The client's company**, for the same reasons as Android — see
[android/README.md](../android/README.md#whose-account). It matters more here,
not less: Apple's In-App Purchase money is paid to the account holder. That must
be the business.

The developer is added to it in App Store Connect.

---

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

## Sign in with Apple is not required

The app signs people in only with its own phone number and SMS code. App Review
Guideline 4.8 says another login service is not required when an app
exclusively uses the company's own account setup and sign-in systems. If Google
or another social login is ever added, check 4.8 again first.

## Other differences worth knowing

- **Push notifications** are off in 1.0. Turning them on needs an APNs key, the
  permission prompt and new privacy answers.
- **Privacy labels** must match the build: see
  [apple-app-privacy.md](../../../docs/store/apple-app-privacy.md).
- **Maps:** the iPhone app shows Apple Maps on a property page.
- **Payments:** the app sells nothing at launch. Premium, if it is ever sold in
  the iPhone app, must use Apple In-App Purchase.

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
