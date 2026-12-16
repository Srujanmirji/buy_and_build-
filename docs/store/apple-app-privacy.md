# App Store Connect: App Privacy answers

App Store Connect, then your app, then **App Privacy**. Go screen by screen.

These answers describe the app as the code is on 16 December 2026, with materials ordering switched off. If ordering, payments, ads, analytics or crash reporting are added later, come back and change them.

## Screen 1: Privacy policy

```text
https://web-production-10592ce0.up.railway.app/privacy
```

Fix the policy first. See `privacy-policy-fixes.md`.

## Screen 2: Do you or your third-party partners collect data from this app?

**Yes, we collect data from this app.**

## Screen 3: Tick these data types

| Section | Tick | What it is in our app | Where it comes from in the code |
|---|---|---|---|
| Contact Info | **Name** | Name on the account | `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/app/(properties,materials,services)/(account)/account.tsx:310` |
| Contact Info | **Email Address** | Optional email on the account | `.../(account)/account.tsx:311-320` |
| Contact Info | **Phone Number** | Sign-in number, and an optional second contact number on a property listing | `apps/mobile/src/features/auth/auth.client.ts:12-35`, `apps/mobile/src/features/estate/post/steps/ReviewStep.tsx:97` |
| Contact Info | **Physical Address** | City, pincode, optional address line, the locality on a listing | `apps/mobile/src/app/onboarding.tsx:48-54`, `apps/mobile/src/features/estate/post/steps/LocationStep.tsx:30-52` |
| User Content | **Emails or Text Messages** | The short note a buyer sends sellers with a materials enquiry | `apps/mobile/src/features/marketplace/enquiry.ts:61-92` |
| User Content | **Photos or Videos** | Listing photos, floor plans, one listing video | `apps/mobile/src/features/estate/post/steps/photos/MediaSection.tsx`, `.../photos/VideoPicker.tsx:25-40` |
| User Content | **Other User Content** | Listing text, business pages, reports, an owner's private note on a lead | `apps/mobile/src/app/sell/service.tsx`, `apps/mobile/src/features/reveals/ReportOrBlock.tsx:42`, `apps/mobile/src/features/reveals/reveals.client.ts` (`setLeadStatus`) |
| Search History | **Search History** | Searches the user saves | `apps/mobile/src/features/estate/savedSearches.client.ts` |
| Identifiers | **User ID** | The account ID that everything above is stored against | `apps/api/src/modules/identity/identity.schema.ts` (`users`) |
| Identifiers | **Device ID** | The push notification token, only if notifications are on | `apps/mobile/src/features/notifications/pushDevice.ts:95-102`, sent through Expo: `apps/api/src/modules/notifications/push-sender.ts:5` |
| Usage Data | **Product Interaction** | Which numbers the user asked for, saved homes, who they blocked | `apps/mobile/src/features/reveals/reveals.client.ts`, `apps/mobile/src/features/estate/useShortlist.ts`, `apps/mobile/src/features/reveals/blocks.client.ts` |
| Other Data | **Other Data Types** | Optional GSTIN. Also the IP address and device description stored with each sign-in, for security | `.../(account)/account.tsx:331-339`, `apps/api/src/modules/identity/identity.schema.ts:140-141` |

## Screen 4: For each data type you ticked

Apple asks the same three questions for every type. The answers are the same for all twelve.

| Question | Answer |
|---|---|
| What is it used for? | **App Functionality** only. Leave every other purpose unticked |
| Is it linked to the user's identity? | **Yes** |
| Is it used for tracking? | **No** |

## Leave these unticked

| Data type | Why |
|---|---|
| Precise Location, Coarse Location | The app has no location permission and never reads the phone's location (`apps/mobile/app.json`). The user types a pincode, which is under Physical Address. Check when you fill this in: we did not find an Apple page that settles whether a typed pincode also counts as Coarse Location |
| Contacts | The app never reads the address book |
| Health, Fitness, Sensitive Info | Not collected |
| Payment Info, Credit Info, Other Financial Info | Nothing is paid for in the app. Ordering is off (`apps/mobile/src/features/marketplace/materialsOrdering.ts`) |
| Purchases | No purchases in the app |
| Browsing History | Not collected |
| Audio Data | No microphone permission (`apps/mobile/app.json`). Sound inside a chosen video is covered by Photos or Videos |
| Gameplay Content, Customer Support | Not collected in the app. "Help and support" opens the website in the browser |
| Advertising Data | No ads |
| Crash Data, Performance Data, Other Diagnostic Data | No crash or analytics SDK (`apps/mobile/package.json`) |
| Environment Scanning, Hands, Head | Not used |

## What you should see at the end

- **Data Used to Track You:** nothing
- **Data Linked to You:** Contact Info, User Content, Search History, Identifiers, Usage Data, Other Data
- **Data Not Linked to You:** nothing

## Note on companies we use

MSG91 (sends the sign-in SMS), Expo (delivers push notifications), Cloudflare (stores photos and videos) and Railway (runs the servers) handle data for us. That is already covered by ticking the data types above. None of them is used for ads or tracking.
