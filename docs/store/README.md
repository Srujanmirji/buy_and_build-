# Putting Buy N Build on Google Play and the App Store

Start here. The other files in this folder are what you copy and paste. Checked against the app's code on 25 December 2026. Google's and Apple's help pages were read on the dates each file gives.

**The Android and iPhone apps are released together.** Both store accounts belong to the client's company. Both apps have the bundle id or package name `in.buynbuild.app`, are offered in India, and are for people aged 18 and over. Neither takes orders, payments or delivery bookings or sells Premium at launch. Both send push alerts, only to people who allow them.

| File                      | What it's for                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `play-store-listing.md`   | Google: listing text and pictures                                                        |
| `play-app-content.md`     | Google: Data safety form and the other declarations                                      |
| `app-store-connect.md`    | Apple: listing text, age rating and review notes                                         |
| `apple-app-privacy.md`    | Apple: App Privacy answers                                                               |
| `images/`                 | The Play icon and feature graphic, and the files they are made from                      |
| `privacy-policy-fixes.md` | Your Privacy and Terms pages: what is still to change, for your client or lawyer to read |

## Before you can submit

Each one of these can stop or reject the app.

- [ ] **Company accounts.** OWNER: confirm that the Google Play and Apple Developer accounts are in the company's name and verified, and that the developer is added to both. See "Setting up the company Play account" below.
- [ ] **Terms about children.** The Terms in the code ban abusive, threatening, hateful and sexually explicit content. They still do not forbid content that exploits or endangers children, and Google requires that. See `privacy-policy-fixes.md`, item 10.
- [ ] **Privacy page.** It still leaves out photos, videos, enquiries, reports and the IP address, and says deletion takes up to 90 days when it is immediate. Get the open points in `privacy-policy-fixes.md` approved and published.
- [ ] **What stays after an account is deleted.** Photos and video are now deleted with the account. The text of old listings is still kept with no end date, and Google wants the reason and period published. See `privacy-policy-fixes.md`, item 6.
- [ ] **Report, block and word filter.** The stores ask for these where people can post. The code has "Report or block" on property pages, business pages, buyer requirements and their answers, the same controls on leads, and a server filter that refuses blocked words in text. OWNER: ask the developer to confirm that the builds you upload and the live server have all of it. Material seller pages have no report button.
- [ ] **Reviewer sign-in.** Google's and Apple's reviewers can't get your SMS. The server supports a reviewer number with a fixed code, for signing in and for Delete account. The developer still has to set `REVIEW_LOGIN_PHONE` and `REVIEW_LOGIN_CODE` on the live API, then you try both on each build you upload.
- [ ] **SMS for real users.** Website codes arrive. The app sends its code a different way, so sign in once on the release build with an ordinary number.
- [ ] **Something to look at.** A reviewer who opens empty sections, test listings or demo shops may reject the app as unfinished. On 25 December 2026 that is what the live app showed. Properties, Materials (with pincode 580020) and Services must each show real content. Don't add made-up listings.
- [ ] **The right builds.** Ask the developer to confirm, for the exact files you upload: made from the latest code, version 1.0.0, uses the live server and `https://www.buynbuild.in`, has ordering and Premium switched off, and has push alerts switched on (Android version code 8 or later, iPhone build 9 or later). Android: targets Android 16 (API level 36) or higher, is an Android App Bundle (.aab) and supports 16 KB memory pages.
- [ ] **Package name.** After creating the app, check on the Play Console home page that `in.buynbuild.app` is registered to the company. It can never be changed or reused. OWNER: in App Store Connect, the bundle ID must be the same.

## Setting up the company Play account

Have these ready before you register. You cannot submit the app until Google has verified the account.

- [ ] The company's D-U-N-S number. You said it has one: check that it is in the name BUY N BUILD INTERNET PRIVATE LIMITED, with the same address as the next line.
- [ ] The company's legal name and address, written exactly the same in the Google payments profile and at Dun & Bradstreet. If they differ, Google can restrict the account.
- [ ] An official company document, and a government ID.
- [ ] The website https://www.buynbuild.in, verified in Google Search Console. Do this early: Google checks your identity and website before it lets you verify phone numbers.
- [ ] The company's official phone number, used by Google for checking and not shown to users.
- [ ] A developer phone number that someone answers. Google sends it a code and **shows it publicly**.
- [ ] A developer email on the company's own domain. Google says it should not be a generic or personal address. Google sends it a code and **shows it publicly**.
- [ ] A contact name, email and phone for Google to reach you. These are not shown to users.
- [ ] A way to pay Google's one-time registration fee.
- [ ] OWNER: trader or non-trader. Every active account must declare this under European and UK law by 1 February 2027, even if the app is only offered in India. Google says an account that doesn't distribute apps there can declare as a non-trader. Your answer must be true, so check it with your lawyer. It is under **Manage account > Account details > About you**. If you ever add a European country or the UK, look at it again first.

Google Play will show the public the company's legal name, address, D-U-N-S number, developer email and developer phone.

## The order to do things

1. Check both company accounts (above).
2. Test that `support@buynbuild.in` receives mail.
3. Send `privacy-policy-fixes.md` to your client or lawyer. Have the developer publish the approved text.
4. Get the reviewer sign-in and both builds from the developer. Try each on a real phone.
5. Take the screenshots from those builds. Look at the feature graphic and icon in `images/` and approve them.
6. Google: fill in `play-store-listing.md`, then `play-app-content.md`. Upload to internal testing first.
7. Apple: the Account Holder signs the latest agreement and the trader question is answered. Create the app record, fill in `app-store-connect.md`, then `apple-app-privacy.md`. Try the build in TestFlight first.
8. Read both listings once more, then submit both.
9. When Apple approves the app it is not live yet: its status is Pending Developer Release. Once Android is ready too, release the iPhone version by hand in App Store Connect.

## Screenshots for both stores

Take each store's pictures on its own kind of phone, from the build you are uploading.

| Store                    | Size                                                                                                                             | How many                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Google Play, phone       | 1080 x 1920 upright (each side 320 to 3,840 px, long side at most 2.3 times the short side). JPEG or 24-bit PNG, no transparency | Up to 8. Take the 6 below; at least 4 at 1080 px or more to be eligible for Google's recommendation layouts |
| App Store, medium iPhone | 1206 x 2622 or 1179 x 2556 upright (iPhone 18 Pro, 17 Pro, 17, 16). **Apple lists this size as required**                        | Take the 6 below                                                                                            |
| App Store, large iPhone  | 1320 x 2868, 1290 x 2796 or 1260 x 2736 upright (iPhone 18 Pro Max, 17 Pro Max, Air)                                             | Take the same 6. Without them, Apple's page asks for 1284 x 2778 or 1242 x 2688 instead                     |

Read on 25 December 2026: Google, [Add preview assets to showcase your app](https://support.google.com/googleplay/android-developer/answer/9866151); Apple, [Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/). Apple takes 1 to 10 pictures for each size, as JPEG or PNG with no transparency.

Apple's page also says that from April 2027, apps built with the iOS 27.1 SDK or later will need iPhone Duo screenshots too. Nothing to do for this submission unless App Store Connect asks.

No tablet or iPad pictures are needed: the iPhone app is not set up for iPad.

The six screens, in this order:

1. Properties home
2. Property search results
3. A property page with photos (on iPhone it can show the map; the Android app has no map)
4. Materials: products with price ranges for a pincode
5. Services: the directory or a business page
6. Materials: one product's page with its price range. Don't use the signed-out You tab for the App Store: it is mostly a sign-in page. Five pictures are enough if there is no good sixth

**Wait before taking the App Store set.** On 25 December 2026 the live app showed one test listing, shops marked "(Demo)" and no service businesses. Take the pictures once real content is in.

Rules for every picture: use real content you are allowed to show. No made-up listings, shops or reviews. No phone number on screen. No "Verified" label or badge in the shot. Don't show Cart, Orders, Premium or a notification prompt. Clear the phone's notification bar first.

## The blanks only you can fill

The main things marked `OWNER` in the store files are here.

| What                                                                                   | Where it goes                                                                         |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| OWNER: the reviewer phone number (from the developer)                                  | Play sign-in details and App Review information                                       |
| OWNER: the reviewer code (from the developer)                                          | The same two places. Type it into the store console only. Never into a file or a chat |
| OWNER: confirmation that support@buynbuild.in receives mail                            | The listing and the Privacy page show this address                                    |
| OWNER: confirmation that both company accounts are verified and the developer is added | Play Console and App Store Connect                                                    |
| OWNER: whether to tick Restrict Minor Access                                           | Target audience                                                                       |
| OWNER: phone screenshots for both stores, from the release builds with real listings   | The listing. See "Screenshots for both stores"                                        |
| OWNER: approval of the Play icon and feature graphic in `images/`                      | The listing                                                                           |
| OWNER: the App Review contact name, phone and email                                    | App Store Connect                                                                     |
| OWNER: that BUY N BUILD INTERNET PRIVATE LIMITED is the name on the Apple account      | App Store copyright line                                                              |
| OWNER: trader or non-trader (ask your lawyer)                                          | The company Play account, and App Store Connect under Business > Agreements           |
| OWNER: a second-choice app name, in case "Buy N Build" is taken                        | App Store Connect, New App window                                                     |

## Three things to remember

- Always write website links with the `www`: `https://www.buynbuild.in`.
- Don't add "verified", star ratings, numbers of listings or sellers, delivery, or "best" and "No. 1" to any listing text or picture.
- Lines marked **Check when you fill this in** could not be confirmed on an official Google or Apple page. Read what the console says and go with that.

## After launch

- [ ] By 15 February 2027: ask the developer to check the app's memory use in Play Console (Android vitals) and its code size (DEX) in the app bundle explorer. If the code is over 10 MB, at least 25% of it must be optimised. Apps that fail may be shown less, or have updates or new installs limited.
