# Putting Buy N Build on Google Play and the App Store

Start here. The other files in this folder are what you copy and paste. Checked against the app's code on 31 December 2026. Google's and Apple's help pages were read on the dates each file gives.

**The Android and iPhone apps are released together.** Both store accounts belong to the client's company. Both apps have the bundle id or package name `in.buynbuild.app`, are offered in India, and are for people aged 18 and over. Neither takes orders, payments or delivery bookings or sells Premium at launch. Both send push alerts, only to people who allow them.

**Where things stand on 31 December 2026.** Android version code 12 and iPhone build 13 of version 1.0.0 are with testers and confirmed working. Google's forms and listing are filled in, except the phone screenshots. Apple's are too, except the points in "The order to do things" below. Nothing has been sent for review.

| File                      | What it's for                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `play-store-listing.md`   | Google: listing text and pictures                                                        |
| `play-app-content.md`     | Google: Data safety form and the other declarations                                      |
| `app-store-connect.md`    | Apple: listing text, age rating and review notes                                         |
| `apple-app-privacy.md`    | Apple: App Privacy answers                                                               |
| `images/`                 | The Play icon and feature graphic, and the files they are made from                      |
| `privacy-policy-fixes.md` | Your Privacy and Terms pages: what is still to change, for your client or lawyer to read |

## Before you can submit

A line without a tick can stop or reject the app.

- [x] **Company accounts.** Both exist, and the developer is an admin on each.
- [x] **Support address.** `support@buynbuild.in` receives mail.
- [ ] **Terms about children.** The Terms in the code ban abusive, threatening, hateful and sexually explicit content. They still do not forbid content that exploits or endangers children, and Google requires that. See `privacy-policy-fixes.md`, item 10.
- [ ] **Privacy page.** It still leaves out photos, videos, enquiries, reports and the IP address, and says deletion takes up to 90 days when it is immediate. Get the open points in `privacy-policy-fixes.md` approved and published.
- [ ] **What stays after an account is deleted.** Photos and video are deleted with the account. The text of old listings is still kept with no end date, and Google wants the reason and period published. See `privacy-policy-fixes.md`, item 6.
- [x] **Report, block and word filter.** The stores ask for these where people can post. The code has "Report or block" on property pages, business pages, buyer requirements and their answers, the same controls on leads, a report link on material shops and products, and a server filter that refuses blocked words in text. Try a report and a block on the builds too: step 8 below.
- [x] **Reviewer sign-in.** It is set up on the live server and tested on both apps. Never write the number or code in this folder.
- [x] **SMS for real users.** Codes arrive on the website and in both released test builds.
- [ ] **Something to look at.** A reviewer who opens empty sections, test listings or demo shops may reject the app as unfinished. On 31 December 2026 the live site showed one test home, no projects, no service businesses, and eight shops marked "(Demo)" for pincode 580020. Properties, Materials (with pincode 580020) and Services must each show real content. Don't add made-up listings.
- [x] **The right builds.** Android version code 12 and iPhone build 13 of version 1.0.0 have push alerts on, and ordering and Premium off. If you send a newer build, check this again. An Android build must also target Android 16 (API level 36) or higher, be an Android App Bundle (.aab) and support 16 KB memory pages.
- [ ] **Package name.** Check on the Play Console home page that `in.buynbuild.app` is registered to the company. It can never be changed or reused.

## The company Play account

The account is set up. Keep these in mind:

- The company's legal name and address must stay written exactly the same in the Google payments profile and at Dun & Bradstreet. If they differ, Google can restrict the account.
- Google Play shows the public the company's legal name, address, D-U-N-S number, developer email and developer phone. Someone must answer that phone and read that email.
- Trader status is answered. It is under **Manage account > Account details > About you**. If you ever add a European country or the UK, look at it again first.

## The order to do things

Only what is left on 31 December 2026. The account admin is anyone with the Admin role in both consoles; the developer has it too.

1. **Client:** get real homes, shops and service businesses listed. At least one shop must serve pincode 580020 ([first-shop.md](../engineering/runbooks/first-shop.md)).
2. **Developer:** remove the test home and the shops marked "(Demo)" once real ones are in.
3. **Client, with a lawyer if you use one:** approve the wording in `privacy-policy-fixes.md`, for the Privacy page and the Terms.
4. **Developer:** publish the approved wording on the website.
5. **Account admin:** in App Store Connect, press **Publish** on the App Privacy answers.
6. **Client:** decide the EU trader answer for Apple. **Account admin:** enter it. See `app-store-connect.md`, "Other questions Apple asks".
7. **Developer:** take the phone screenshots for both stores (below) and add them. In App Store Connect, attach the build to version 1.0.0.
8. **Developer:** on both apps, try the reviewer sign-in, a report and a block, and pincode 580020 once more.
9. **Client:** read both listings and agree a release date.
10. **Account admin:** get both apps ready to send.
    - Check the package name (above).
    - In App Store Connect, check that the App Review contact name, phone and email are saved.
    - In Play Console, open **Publishing overview** and turn on managed publishing. Without it, the Android app goes live as soon as Google approves it. **Check when you fill this in:** Google says it can't be used the first time an app is published, and recommends publishing to a closed testing track first. If you can't turn it on, don't send the Android app yet: ask the developer to set up a closed test first. Read on 31 December 2026: [Control when app changes are reviewed and published](https://support.google.com/googleplay/android-developer/answer/9859654).
11. **Account admin:** once managed publishing is on, send both apps for review.
12. **Account admin:** release both together, by hand, on the agreed date. Until then, an approved iPhone app waits as Pending Developer Release, and an approved Android app waits under "Changes ready to publish".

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

**Wait before taking them.** On 31 December 2026 the live site showed one test home, shops marked "(Demo)" and no service businesses. Take the pictures once real content is in.

Rules for every picture: use real content you are allowed to show. No made-up listings, shops or reviews. No phone number on screen. No "Verified" label or badge in the shot. Don't show Cart, Orders, Premium or a notification prompt. Clear the phone's notification bar first.

## The blanks only you can fill

What is still open from the lines marked `OWNER` in the store files.

| What                                                                                 | Where it goes                                                     |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| OWNER: phone screenshots for both stores, from the release builds with real listings | The listing. See "Screenshots for both stores"                    |
| OWNER: the client's OK on the privacy wording                                        | The Privacy page, then **Publish** on Apple's App Privacy answers |
| OWNER: trader or non-trader for Apple (ask your lawyer)                              | App Store Connect, under Business > Agreements                    |
| OWNER: the App Review contact name, phone and email, if they are not saved yet       | App Store Connect, App Review information                         |
| OWNER: whether to tick Restrict Minor Access. It is optional                         | Play Console, Target audience                                     |

## Three things to remember

- Always write website links with the `www`: `https://www.buynbuild.in`.
- Don't add "verified", star ratings, numbers of listings or sellers, delivery, or "best" and "No. 1" to any listing text or picture.
- Lines marked **Check when you fill this in** could not be confirmed on an official Google or Apple page. Read what the console says and go with that.

## After launch

- [ ] By 15 February 2027: ask the developer to check the app's memory use in Play Console (Android vitals) and its code size (DEX) in the app bundle explorer. If the code is over 10 MB, at least 25% of it must be optimised. Apps that fail may be shown less, or have updates or new installs limited.
