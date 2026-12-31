# App Store Connect: App Privacy answers

App Store Connect, then your app, then **App Privacy**. Go screen by screen.

**Status on 31 December 2026:** the answers are saved in App Store Connect but not published. The client approves the privacy wording first, then an account admin presses **Publish**.

These answers describe version 1.0.0 (build 13) as the code is on 31 December 2026, with push notifications switched on and materials ordering and Premium switched off. If either of those is turned on, or payments, ads, analytics or another company's crash reporting tool are added, come back and change them before that version goes out.

These answers cover the app. In the app, a service business that asks to be verified sends its PAN number and pictures of its papers, and that is declared below. OWNER: the website collects more papers, from sellers, agents and property owners. The app opens those pages in Safari, not inside itself; ask your lawyer whether they must be declared here too.

## Screen 1: Privacy policy

```text
https://www.buynbuild.in/privacy
```

Fix the policy first. See `privacy-policy-fixes.md`. It must also mention error reports, to match the Diagnostics answers below.

## Screen 2: Do you or your third-party partners collect data from this app?

**Yes, we collect data from this app.**

## Screen 3: Tick these data types

| Section | Tick | What it is in our app | Where it comes from in the code |
|---|---|---|---|
| Contact Info | **Name** | Name on the account, and the name on a message to our team | `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/features/account/EditProfileForm.tsx`, `apps/mobile/src/features/support/AskTeamForm.tsx` |
| Contact Info | **Email Address** | Optional email on the account, and the email on a message to our team | the same three files |
| Contact Info | **Phone Number** | Sign-in number, an optional second contact number on a property listing, and an optional number on a message to our team | `apps/mobile/src/features/auth/auth.client.ts`, `apps/mobile/src/features/estate/post/steps/review/VisitTimes.tsx`, `apps/mobile/src/features/support/AskTeamForm.tsx` |
| Contact Info | **Physical Address** | City, pincode and optional address line on the account. On a listing, the pincode, the locality and an optional full street address, which stays private. The area, city and pincode of a business, and the pincode on an enquiry to shops | `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/features/estate/post/steps/LocationStep.tsx`, `apps/mobile/src/features/estate/post/steps/MoreLocation.tsx`, `apps/mobile/src/features/trades/businessForm.ts`, `apps/mobile/src/features/marketplace/enquiry.ts` |
| User Content | **Emails or Text Messages** | Messages people send each other in the app: to an owner or a builder, the note to shops with an enquiry, the answer to a buyer's requirement, and the buyer's reply. Apple counts private messages inside an app here | `apps/mobile/src/features/reveals/reveals.client.ts`, `apps/mobile/src/features/marketplace/enquiry.ts`, `apps/mobile/src/features/requirements/requirements.client.ts` |
| User Content | **Photos or Videos** | Listing photos, floor plans, one listing video, pictures of property papers, photos of past work, and pictures of a service business's PAN card, GST certificate, trade licence or Council of Architecture registration. Chosen from the phone or taken with the camera | `apps/mobile/src/features/estate/post/steps/photos/PhotoGrid.tsx`, `.../photos/VideoPicker.tsx`, `.../steps/review/ProofRow.tsx`, `apps/mobile/src/features/trades/WorkForm.tsx`, `apps/mobile/src/features/trades/CheckCard.tsx` |
| User Content | **Customer Support** | Messages to our team, from **Help** in the You tab when signed in, and from **Ask our team** on a material. Kept with the topic, name, email and optional phone number | `apps/mobile/src/features/support/support.client.ts`, `apps/mobile/src/features/support/NewMessage.tsx`, `apps/mobile/src/app/material/[code]/ask.tsx` |
| User Content | **Other User Content** | Listing text, business pages, past jobs, buyer requirements, reports, a private note on a lead | `apps/mobile/src/app/sell/service.tsx`, `apps/mobile/src/features/requirements/RequirementFormView.tsx`, `apps/mobile/src/features/reveals/ReportOrBlock.tsx`, `apps/mobile/src/features/reveals/LeadSheet.tsx` |
| Search History | **Search History** | Searches the user saves | `apps/mobile/src/features/estate/savedSearches.client.ts` |
| Identifiers | **User ID** | The account ID that everything above is stored against | `apps/api/src/modules/identity/identity.schema.ts` (`users`) |
| Identifiers | **Device ID** | The push token of a phone that allows alerts, sent to our server and Expo. In builds from 9 | `apps/mobile/src/features/notifications/pushDevice.ts` |
| Usage Data | **Product Interaction** | Which numbers the user asked for, saved homes, "I'm interested", who they blocked, and which notifications they read. Opening a listing also adds one to its view count, without keeping who opened it | `apps/mobile/src/features/reveals/reveals.client.ts`, `apps/mobile/src/features/estate/useShortlist.ts`, `apps/mobile/src/features/trades/useSendInterest.ts`, `apps/mobile/src/features/reveals/blocks.client.ts`, `apps/mobile/src/features/estate/estate.client.ts` |
| Other Data | **Other Data Types** | Optional GSTIN. For a service business that asks to be verified: its PAN number, and the number of its GST registration, trade licence or Council of Architecture registration. Also the IP address and software description stored with each sign-in, and a scrambled form of the IP address kept for a short time when a code is asked for, for security | `apps/mobile/src/features/account/EditProfileForm.tsx`, `apps/mobile/src/features/trades/checkRules.ts`, `apps/mobile/src/features/trades/owner.client.ts`, `apps/api/src/modules/identity/identity.schema.ts` (`sessions`) |
| Diagnostics | **Crash Data** | When something in the app breaks, it sends our server the error message, technical trace, screen name (when known), app version and a short description of the phone software | `apps/mobile/src/lib/reportError.ts`, `apps/api/src/platform/observability/observability.routes.ts` |
| Diagnostics | **Other Diagnostic Data** | The same kind of report when the app cannot read an item in a list | `apps/mobile/src/lib/api.ts`, `apps/mobile/src/lib/reportError.ts` |

## Screen 4: For each data type you ticked

Apple asks the same three questions for every type. The answers are the same for all fifteen, except that the two Diagnostics types are **not** linked to the user: those reports are sent without the account, name or number.

| Question | Answer |
|---|---|
| What is it used for? | **App Functionality** only. Leave every other purpose unticked |
| Is it linked to the user's identity? | **Yes** for the first thirteen. **No** for Crash Data and Other Diagnostic Data |
| Is it used for tracking? | **No** |

## Leave these unticked

| Data type | Why |
|---|---|
| Precise Location, Coarse Location | The app has no location permission and never reads the phone's location (`apps/mobile/app.json`). The user types a pincode, which is under Physical Address. Check when you fill this in: Apple defines Coarse Location as the location "of a user or device" at low resolution, and its page (read 25 December 2026) does not say whether a typed pincode counts (the Google form takes the cautious answer and ticks Approximate location) |
| Contacts | The app never reads the address book |
| Health, Fitness | Not collected |
| Sensitive Info | Apple's examples are things like race, religion, disability, political opinion and biometric data. It does not name PAN or other ID numbers, so those go under Other Data Types |
| Payment Info, Credit Info, Other Financial Info | Nothing is paid for in the app. Ordering and Premium are off (`apps/mobile/src/features/marketplace/materialsOrdering.ts`) |
| Purchase History | No purchases in the app |
| Browsing History | Not collected |
| Audio Data | No microphone permission (`apps/mobile/app.json`). Sound inside a chosen video is covered by Photos or Videos |
| Gameplay Content | This is not a game |
| Other User Contact Info | The app asks for no other way to reach someone |
| Other Usage Data | What we keep is already under Product Interaction |
| Advertising Data | No ads |
| Performance Data | The app does not measure or send launch time, speed or battery use |
| Environment Scanning, Hands, Head | Not used |

## What you should see at the end

- **Data Used to Track You:** nothing
- **Data Linked to You:** Contact Info, User Content, Search History, Identifiers, Usage Data, Other Data
- **Data Not Linked to You:** Diagnostics

## Why we answered this way

Checked on 27 December 2026 against [Apple's own page](https://developer.apple.com/app-store/app-privacy-details/).

- **Camera.** It has no box of its own. The pictures taken with it are under Photos or Videos.
- **PAN and licence numbers.** Apple's list has no box for ID numbers. "Other Data Types" is for anything the list does not mention.
- **Messages to our team.** Apple lets some optional support forms go undeclared, but only if they meet every condition on its page. "Ask our team" is part of buying materials, so we declare it.
- **IP address.** Apple says to declare a stored IP address by how it is used, and gives location, device ID and diagnostics as examples. We use it only to protect sign-in, which none of those describes, so it is under Other Data Types.
- **App Functionality.** Apple's meaning includes signing people in, preventing fraud, security, fixing crashes and customer support.
- **Analytics is left unticked.** Owners see how many times their listing was opened, and our admin pages show totals. We treat those as part of running the service. OWNER: Apple's Analytics purpose includes measuring "audience size", so if you start using these numbers to study or plan the business, tick Analytics for Product Interaction too.
- **Location inside photos.** The iPhone app saves a fresh JPEG before sending a photo, which leaves out where it was taken. Our server also removes it from listing, project and past work photos. This was read in the code, not tested with a real photo.

**Not checked:** what Railway and Cloudflare keep in their own logs, and what the website collects.

## The privacy file inside the iPhone app

This is separate from the answers above. Apple requires a reason for certain system calls, written in a privacy file inside the app ([Apple's page](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)). Its page says apps without one are not accepted.

`expo-file-system` contains calls that check disk space. In the built app that package's own privacy file is missing (`ExpoFileSystem_privacy.bundle` is empty; we have not confirmed why), so build 6 gave no reason for them. From build 7 the reason is in `ios.privacyManifests` in `apps/mobile/app.json`: `E174.1`, checking there is room to write files. The package also lists `85F4.1`, showing disk space to people, which our app does not do.

If Apple sent an email with "ITMS-91053" in it, this is the likely reason. If one arrives for build 7 and still names ExpoFileSystem, the reason has to go inside that bundle as well. After every Expo upgrade, check that each `*_privacy.bundle` in the finished app has a `PrivacyInfo.xcprivacy` in it, or that `app.json` covers it.

Optional: list the data types above in that file too. Ours says none (`NSPrivacyCollectedDataTypes` is empty).
