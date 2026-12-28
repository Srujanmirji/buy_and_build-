# App Store Connect (Apple)

Copy each grey box into the field with the same name. The limit and the measured length are next to each one.
Anything written as `OWNER: ...` is for you to fill in.

The iPhone app is released together with the Android app, from the company's own Apple account. These answers describe version 1.0.0 as the code is on 25 December 2026.

Checked on 25 December 2026 against Apple's help pages, linked where they matter. App Store Connect itself has not been opened yet, so if a label differs, go with what the screen says.

## App record (New App window)

**Done on 25 December 2026.** The record is "Buy N Build", Apple ID 6852006100. Version 1.0.0 is set to manual release and its listing text is saved as a draft. Build 1 was uploaded to TestFlight the same day. Nothing has been sent to App Review.

Create this once. It needs the Account Holder, Admin or App Manager role, and Apple blocks it until the Account Holder has signed the latest agreement in **Business** ([Add a new app](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/)).

| Field | Answer |
|---|---|
| Platform | iOS |
| Name, language, bundle ID | From "App information" below |
| SKU | `buynbuild-ios-1`. Only the company sees it. It can't be changed later |
| User access | Full Access |

`in.buynbuild.app` appears in the bundle ID list only after it is registered to the company's team, in Xcode or on the developer website. It can't be changed after the first upload.

## App information

### Name (limit 30 characters, now 11)

```text
Buy N Build
```

If Apple says the name is taken, stop and tell the developer. Don't invent another one. The client should choose a second name in advance: on 25 December 2026 the Indian App Store had an app called "Buy and Build" from another developer. That is not the same name, but only the New App window shows whether "Buy N Build" is free.

### Subtitle (limit 30 characters, now 30)

```text
Homes, materials, local trades
```

### Other fields

| Field | Answer |
|---|---|
| Bundle ID | `in.buynbuild.app` |
| Primary language | English (U.K.). App Store Connect didn't offer English (India) on 25 December 2026 |
| Primary category | Lifestyle |
| Secondary category | Shopping (optional) |
| Price | Free |
| In-app purchases | None. Nothing is on sale in the app |
| Availability | India only |
| Devices | iPhone only (the app is not set up for iPad) |
| Version | 1.0.0 |
| Version release | **Manually release this version.** The other choice can put the iPhone app live as soon as Apple approves it, before Android is ready |

## Version page

### Promotional text (limit 170 characters, now 130)

```text
Look for a home to buy or rent, compare building material prices for your pincode, and find local trades. Open to anyone in India.
```

### Description (limit 4000 characters, now 2413)

```text
Buy N Build brings three things you need when you find, build or repair a home into one app: property, building materials and local trades. It is open to people anywhere in India. What you see in each place depends on who has listed there.

PROPERTIES
- Look for homes to buy or rent, PGs, plots and commercial spaces
- Filter by the things that matter to you and sort the results
- Open a listing to see its price, details, locality and any photos the owner added
- Save homes you like, and save a search to come back to
- Post your own property with photos and an optional video
- Say what you are looking for, so that agents, builders and owners can answer you
- Contact the owner, agent or builder from the listing. You can see a limited number of phone numbers free each month

BUILDING MATERIALS
- Browse materials, then enter your pincode to see which shops serve it
- With your pincode set, see estimated price ranges including GST, and open a product to compare the prices that shops have added
- Send an enquiry to the shops you choose, with the quantity and a short note
- The shop can call you back. You agree the price and everything else with them directly

LOCAL TRADES
- Find architects, contractors, electricians, plumbers, carpenters, painters and more
- Open a business page to read what they say about their work
- Ask for the business's number and call them yourself
- Run a business in one of these trades? List it from the app

YOUR NUMBER, YOUR CHOICE
- Browse without an account. You sign in with your mobile number to contact people, save or post
- Phone numbers are not shown on public listings. Someone signed in has to ask for them
- When you ask for a number, or send a shop an enquiry, that person or business gets your number, and your name if you have added it, so they can call you back. With an enquiry, the shop also gets your pincode
- Report a property, a business page or a buyer requirement, or block the person behind it
- Delete your account at any time from the You tab

Buy N Build connects you with owners, agents, shops and businesses. It is not a party to your deal, and you cannot order or pay in the app. Price ranges for materials are estimates, and a shop's own price can change, so confirm it with the shop. Check the property, the papers, the price and the work for yourself before you pay anyone.

For people aged 18 and over.

Questions: support@buynbuild.in
```

### Keywords (limit 100 bytes, now 99)

No spaces after the commas. Words already in the name don't need repeating. Apple asks for each word to be longer than two characters, so "PG" is not here.

```text
property,flat,house,rent,plot,commercial,cement,steel,plumber,electrician,architect,contractor,shop
```

### Support URL

```text
https://www.buynbuild.in/support
```

### Marketing URL (optional)

```text
https://www.buynbuild.in
```

### Privacy Policy URL

```text
https://www.buynbuild.in/privacy
```

Always use the `www`. Fix the policy before you submit: see `privacy-policy-fixes.md`.

### Copyright

```text
2026 BUY N BUILD INTERNET PRIVATE LIMITED
```

This is the company name on the Apple account, checked on 25 December 2026.

## Screenshots

See `README.md`, "Screenshots for both stores".

## Age rating

In **App Information**, click **Set Up Age Ratings**. Apple's categories were read on 25 December 2026 ([definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/), [steps](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)).

| Question about | Answer |
|---|---|
| Parental controls, age assurance | No |
| Unrestricted web access | No |
| User-generated content | Yes. People post property listings, photos, videos, business pages and buyer requirements |
| Social media | No. There is no feed and there are no likes, comments or reposts |
| Social media disabled for users under 13 | No, or leave it unticked. That answer needs Apple's age check, which the app does not use |
| Messaging and chat | Yes. There is no live chat, but a buyer can send shops a note with an enquiry, and people can answer a buyer's requirement with a message. Apple's definition covers users who "directly communicate with one another" by text |
| Shared location | No. A listing shows the property's place, not where a person is |
| Advertising | No |
| Profanity, horror, dating | None / No |
| Alcohol, tobacco or drugs | Infrequent. A rental or PG listing can say that smoking or drinking is allowed in the house. The app has no other content about them |
| Medical or wellness | None / No |
| Mature themes, sexual content, nudity | None |
| Violence, guns or other weapons | None |
| Gambling, simulated gambling, contests, loot boxes | None / No |
| Age categories and override | Choose **Override to Higher Age Rating**, then **18+**. This is required: the answers above give a low rating, and our Terms say users must be 18. Do not choose Made for Kids |
| Age suitability URL | Leave empty |

## Other questions Apple asks

| Question | Answer |
|---|---|
| Does the app use encryption? | Only the standard HTTPS built into iOS, which is the exempt answer. The build already says so (`ITSAppUsesNonExemptEncryption` is false), so Apple should not ask. If it does, choose the answer for standard or exempt encryption |
| Does it contain third-party content? | Yes. Users post listings and photos, and confirm they have the right to (Terms, section 3) |
| Does it use the advertising identifier (IDFA)? | No |
| EU trader status (DSA) | OWNER: this must be answered even for an India-only app. An Account Holder or Admin does it in **Business > Agreements > Compliance > Digital Services Act**. Apple says that if you don't distribute in the EU, "you're not acting as a trader on the App Store", which points to **This is not a trader account**. It is a legal statement by the company, so the client confirms it. If an EU country is ever added, answer it again first ([Apple's page](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)) |

## App Review information

**Do not press Submit until the reviewer sign-in exists.** Sign-in is by SMS code only, and Apple's reviewer cannot receive your SMS. See `README.md`, "Before you can submit".

Sign in with Apple is not needed: the app uses only its own sign-in (phone number and SMS code), with no third-party or social login. App Review Guideline 4.8 lists that as a case where another login service is not required.

| Field | Answer |
|---|---|
| Sign-in required | Yes (tick it, so the sign-in fields appear) |
| User name | OWNER: the reviewer phone number, once the developer has set it up |
| Password | OWNER: the reviewer code, once the developer has set it up. Type it into App Store Connect only. Never save it in this folder or in chat |
| Contact first and last name | OWNER: the person Apple can reach |
| Contact phone | OWNER: a phone number that will be answered, starting +91 |
| Contact email | OWNER: an email that will be read the same day |

### Review notes (limit 4000 bytes, now 3957; re-check if you add much)

Before you paste:

- OWNER: the notes point to the User name and Password fields above, so put the number and the code only there.
- OWNER: ask the developer to confirm that the live server has the blocked-word filter and the report and block controls, and that the build has no ordering and no Premium product, and that push alerts work (from build 9).

```text
Buy N Build is a compare-and-connect marketplace for India: property listings, building material prices by pincode with enquiries to shops, and a directory of local trades.

The app takes no orders or payments, arranges no delivery and sells nothing. Premium is not on sale and there are no in-app purchases. There are no ads and no tracking.

You can browse without signing in.

The first time the app opens, tap "Look around" on the welcome screen.

HOW TO SIGN IN
The app uses only our own sign-in, a phone number and an SMS code; there is no third-party or social login. We have set up a reviewer login with a fixed code, so you do not need to receive an SMS.
1. Open the You tab and tap Sign in.
2. Enter the 10-digit number given in the User name field of the sign-in information (the +91 is already filled in).
3. Tap Send code.
4. Enter the code given in the Password field of the sign-in information. If the app does not go on by itself, tap Sign in.
If an "About you" screen appears, tap Skip.
You are then back on the You tab. Tap Home to go on.

WHAT TO OPEN
- Properties: on Home, open a listing.
- Materials: on Home, tap Materials at the top. Tap "Set your pincode" (or "Near" and a pincode) at the top, enter 580020 and tap Show shops.
- Services: on Home, tap Services at the top. Open a business.
- Post a property: Properties, then the Sell tab.

PHONE NUMBERS
Phone numbers are locked until a signed-in user asks for one. Each account has a limited number of free requests a month. The user is told first that the other person will receive their number.

PLEASE DO NOT PUBLISH
An owner's listing or a business page may go live straight away. Please look at the posting screens but do not publish. Photos are taken with the camera or picked from the photo library, and a video is picked from the library; the app does not use the microphone.

USER-GENERATED CONTENT
- Filter: our server refuses text that others will read (such as listings, business pages, buyer requirements, answers and enquiry notes) if it contains a listed abusive, sexual or hate word. It matches whole words in text; it does not check photos or video.
- Report: open a property or a business, scroll down and tap "Report or block". The same link is on buyer requirements and the answers to them, and a lead has its own report and block controls. Buyer requirements open only to approved agents and builders and to owners whose listing we have checked, so a new account sees "Not open to you yet". Answers and leads appear only after another person contacts the account. Reports go to our team.
- Block: blocked people are listed in the You tab and can be unblocked there.
- Moderation: our team reviews listings and can remove them. Listings from agents and builders are checked before they appear; owners' listings and business pages appear straight away and are checked after.
- A material product has "Report this product" at the bottom, and a shop has "Report this shop", which opens a report form.
- Blocking someone from a property or a business also removes their properties and businesses from your app.
- Contact: support@buynbuild.in

ACCOUNT DELETION
You tab, then "Delete account" at the bottom. It asks for a code sent to the account's number; for the reviewer login, enter the same fixed code as in the Password field. Deleting cannot be undone, and signing in again starts a new, empty account, so please do not delete the reviewer account between resubmissions.

PERMISSIONS
- Photos: to attach photos, a video or a property paper to a listing, and photos of past work or proof papers to a business.
- Camera: asked for only when the user chooses Take a photo.
- Location: not requested. Users type a pincode. If a listing has a pin, its page shows it on a small Apple map; tapping it opens Google Maps outside the app.
- Push notifications (from build 9): optional alerts about the person's own listings, enquiries and saved searches. The app explains them first, works without them, and Account has a switch to turn them off. No marketing.

PRIVACY POLICY
Linked from the sign-in screen and from You > About and policies.
```

**Stop before submitting.** Looked at on the live server on 25 December 2026:

- Properties has one listing, titled "Test listing". Its text says "Please ignore it".
- Materials prices come from shops marked "(Demo)".
- Services has no businesses, so "Open a business" in the notes above cannot be done.

App Review Guideline 2.1 says placeholder text and other temporary content must be removed before submission. OWNER: get real listings, shops and businesses in, and have the test ones removed, before the app goes to App Review. TestFlight with the company's own team can go ahead now.

OWNER: try pincode 580020 on the live app first and make sure it shows something. If it doesn't, put a pincode that does into the notes.
