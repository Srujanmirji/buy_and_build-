# App Store Connect: App Privacy answers

App Store Connect, then your app, then **App Privacy**. Go screen by screen.

These answers describe version 1.0.0 as the code is on 25 December 2026, with materials ordering, Premium and push notifications switched off. If any of those is turned on, or payments, ads, analytics or another company's crash reporting tool are added, come back and change them before that version goes out.

These answers cover the app. OWNER: the website also collects identity documents from people who apply to be verified; ask your lawyer whether that must be declared here too.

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
| Contact Info | **Name** | Name on the account | `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/features/account/EditProfileForm.tsx` |
| Contact Info | **Email Address** | Optional email on the account | the same two files |
| Contact Info | **Phone Number** | Sign-in number, and an optional second contact number on a property listing | `apps/mobile/src/features/auth/auth.client.ts`, `apps/mobile/src/features/estate/post/steps/ReviewStep.tsx` |
| Contact Info | **Physical Address** | City, pincode, optional address line, the pincode and locality on a listing | `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/features/estate/post/steps/LocationStep.tsx` |
| User Content | **Emails or Text Messages** | The note a buyer sends shops with an enquiry, and the answer to a buyer's requirement | `apps/mobile/src/features/marketplace/enquiry.ts`, `apps/mobile/src/features/requirements/RespondSheet.tsx` |
| User Content | **Photos or Videos** | Listing photos, floor plans, one listing video, and pictures of property papers | `apps/mobile/src/features/estate/post/steps/photos/PhotoGrid.tsx`, `.../photos/VideoPicker.tsx`, `.../steps/review/ProofRow.tsx` |
| User Content | **Other User Content** | Listing text, business pages, buyer requirements, reports, a private note on a lead | `apps/mobile/src/app/sell/service.tsx`, `apps/mobile/src/features/requirements/RequirementFormView.tsx`, `apps/mobile/src/features/reveals/ReportOrBlock.tsx`, `apps/mobile/src/features/reveals/LeadSheet.tsx` |
| Search History | **Search History** | Searches the user saves | `apps/mobile/src/features/estate/savedSearches.client.ts` |
| Identifiers | **User ID** | The account ID that everything above is stored against | `apps/api/src/modules/identity/identity.schema.ts` (`users`) |
| Usage Data | **Product Interaction** | Which numbers the user asked for, saved homes, "I'm interested", who they blocked | `apps/mobile/src/features/reveals/reveals.client.ts`, `apps/mobile/src/features/estate/useShortlist.ts`, `apps/mobile/src/features/trades/useSendInterest.ts`, `apps/mobile/src/features/reveals/blocks.client.ts` |
| Other Data | **Other Data Types** | Optional GSTIN. Also the IP address and device description stored with each sign-in, for security | `apps/mobile/src/features/account/EditProfileForm.tsx`, `apps/api/src/modules/identity/identity.schema.ts` (`sessions`) |
| Diagnostics | **Crash Data** | When a screen breaks, the app sends our server the error message, technical trace, screen name (when known) and app version | `apps/mobile/src/lib/reportError.ts`, `apps/api/src/platform/observability/observability.routes.ts` |
| Diagnostics | **Other Diagnostic Data** | The same kind of report when the app cannot read an item in a list | `apps/mobile/src/lib/api.ts`, `apps/mobile/src/lib/reportError.ts` |

## Screen 4: For each data type you ticked

Apple asks the same three questions for every type. The answers are the same for all thirteen, except that the two Diagnostics types are **not** linked to the user: those reports are sent without the account, name or number.

| Question | Answer |
|---|---|
| What is it used for? | **App Functionality** only. Leave every other purpose unticked |
| Is it linked to the user's identity? | **Yes** for the first eleven. **No** for Crash Data and Other Diagnostic Data |
| Is it used for tracking? | **No** |

## Leave these unticked

| Data type | Why |
|---|---|
| Precise Location, Coarse Location | The app has no location permission and never reads the phone's location (`apps/mobile/app.json`). The user types a pincode, which is under Physical Address. Check when you fill this in: Apple defines Coarse Location as the location "of a user or device" at low resolution, and its page (read 25 December 2026) does not say whether a typed pincode counts (the Google form takes the cautious answer and ticks Approximate location) |
| Device ID | No push notifications in 1.0, so no push token is made or sent, and the iPhone build does not ask Apple for the push permission. Tick it before a version with push goes out (`apps/mobile/src/features/notifications/pushDevice.ts`) |
| Contacts | The app never reads the address book |
| Health, Fitness, Sensitive Info | Not collected |
| Payment Info, Credit Info, Other Financial Info | Nothing is paid for in the app. Ordering and Premium are off (`apps/mobile/src/features/marketplace/materialsOrdering.ts`) |
| Purchases | No purchases in the app |
| Browsing History | Not collected |
| Audio Data | No microphone permission (`apps/mobile/app.json`). Sound inside a chosen video is covered by Photos or Videos |
| Gameplay Content, Customer Support | Not collected in the app. "Help and support" opens the website in the browser |
| Advertising Data | No ads |
| Performance Data | The app does not measure or send launch time, speed or battery use |
| Environment Scanning, Hands, Head | Not used |

## What you should see at the end

- **Data Used to Track You:** nothing
- **Data Linked to You:** Contact Info, User Content, Search History, Identifiers, Usage Data, Other Data
- **Data Not Linked to You:** Diagnostics

## Note on companies we use

MSG91 (sends the sign-in SMS), Cloudflare (stores photos and videos) and Railway (runs the servers) handle data for us. That is already covered by ticking the data types above. None of them is used for ads or tracking. Add Expo and Apple when push notifications are turned on. On a property page the iPhone app shows the listing's pin on Apple Maps.
