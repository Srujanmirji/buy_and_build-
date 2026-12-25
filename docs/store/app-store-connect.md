# App Store Connect (Apple)

Copy each grey box into the field with the same name. The limit and the measured length are next to each one.
Anything written as `OWNER: ...` is for you to fill in.

The iPhone app is released together with the Android app, from the company's own Apple account. These answers describe version 1.0.0 as the code is on 25 December 2026.

## App information

### Name (limit 30 characters, now 11)

```text
Buy N Build
```

If Apple says the name is taken, stop and tell the developer. Don't invent another one.

### Subtitle (limit 30 characters, now 30)

```text
Homes, materials, local trades
```

### Other fields

| Field | Answer |
|---|---|
| Bundle ID | `in.buynbuild.app` |
| Primary language | English (India). If it isn't offered, English (U.K.) |
| Primary category | Lifestyle |
| Secondary category | Shopping (optional) |
| Price | Free |
| In-app purchases | None. Nothing is on sale in the app |
| Availability | India only |
| Devices | iPhone only (the app is not set up for iPad) |
| Version | 1.0.0 |

## Version page

### Promotional text (limit 170 characters, now 130)

```text
Look for a home to buy or rent, compare building material prices for your pincode, and find local trades. Open to anyone in India.
```

### Description (limit 4000 characters, now 2251)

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
- Where shops have added prices, compare estimated price ranges including GST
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
- When you ask for a number, or send a shop an enquiry, that person or business gets your number, and your name if you have added it, so they can call you back
- Report a property, a business page or a buyer requirement, or block the person behind it
- Delete your account at any time from the Account tab

Buy N Build connects you with owners, agents, shops and businesses. It is not a party to your deal, and you cannot order or pay in the app. Prices shown for materials are estimates. Check the property, the papers, the price and the work for yourself before you pay anyone.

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

OWNER: confirm this is the legal name on the Apple account.

## Screenshots

See `README.md`, "Screenshots for both stores".

## Age rating

Check when you fill this in: the exact wording of Apple's questionnaire was not confirmed. Answer by meaning.

| Question about | Answer |
|---|---|
| Violence, horror, sexual content, nudity, profanity | None |
| Alcohol, tobacco, drugs, medical content | None |
| Gambling, contests, loot boxes | None / No |
| Unrestricted web access | No |
| User-generated content | Yes. People post property listings, photos, videos, business pages and buyer requirements |
| Messaging or chat | There is no chat. A buyer can attach a short note to a materials enquiry, and agents, builders and owners can answer a buyer's requirement with a message. If Apple's wording counts that as messaging, answer Yes |
| Advertising | No |
| Parental controls, age assurance | No |
| Made for Kids | No. The terms say users must be 18 or older. If Apple offers to set a higher rating by hand, choose 18+ |

## Other questions Apple asks

| Question | Answer |
|---|---|
| Does the app use encryption? | Only standard HTTPS. This is the exempt answer. Check when you fill this in: the wording of the options |
| Does it contain third-party content? | Yes. Users post listings and photos, and confirm they have the right to (Terms, section 3) |
| Does it use the advertising identifier (IDFA)? | No |
| EU trader status (DSA) | OWNER: the app is offered in India only. Check what App Store Connect asks, and answer truthfully (ask your lawyer) |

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

### Review notes (limit 4000 bytes, now 3019 with the OWNER line as written; re-check if you add much)

Before you paste:

- OWNER: replace `OWNER: reviewer phone number` with the number. Put the code only in the Password field above.
- OWNER: ask the developer to confirm that the live server has the blocked-word filter and the report and block controls, and that the build has no ordering, no Premium product and no push alerts.

```text
Buy N Build is a compare-and-connect marketplace for India: property listings, building material prices by pincode with enquiries to shops, and a directory of local trades.

The app takes no orders or payments, arranges no delivery and sells nothing. Premium is not on sale and there are no in-app purchases. There are no ads and no tracking.

You can browse without signing in.

HOW TO SIGN IN
The app uses only our own sign-in, a phone number and an SMS code; there is no third-party or social login. We have set up a reviewer login with a fixed code, so you do not need to receive an SMS.
1. Open the Account tab and tap Sign in.
2. Enter this 10-digit number (the +91 is already filled in): OWNER: reviewer phone number
3. Tap Send code.
4. Enter the code given in the Password field of the sign-in information.
If a "A few details" screen appears, fill it in with anything or tap Skip for now.

WHAT TO OPEN
- Properties: the app opens here. Open a listing.
- Materials: tap Materials at the top. Enter pincode 580020.
- Services: tap Services at the top. Open a business.
- Post a property: Properties, then the Sell tab.

PHONE NUMBERS
Phone numbers are locked until a signed-in user asks for one. Each account has a limited number of free requests a month. The user is told first that the other person will receive their number.

PLEASE DO NOT PUBLISH
An owner's listing or a business page may go live straight away. Please look at the posting screens but do not publish. Photos and a video are picked from the photo library; the app does not use the camera or the microphone.

USER-GENERATED CONTENT
- Filter: our server refuses text that others will read (such as listings, business pages, buyer requirements, answers and enquiry notes) if it contains a listed abusive, sexual or hate word. It matches whole words in text; it does not check photos or video.
- Report: "Report or block" is on property pages, business pages, buyer requirements and the answers to them; a lead has its own report and block controls. Reports go to our team.
- Block: blocked people are listed in the Account tab and can be unblocked there.
- Moderation: our team reviews listings and can remove them. Listings from agents and builders are checked before they appear; owners' listings and business pages appear straight away and are checked after.
- Contact: support@buynbuild.in

ACCOUNT DELETION
Account tab, then "Delete account" at the bottom. It asks for a code sent to the account's number; for the reviewer login, enter the same fixed code as in the Password field. Deleting cannot be undone, and signing in again starts a new, empty account, so please do not delete the reviewer account between resubmissions.

PERMISSIONS
- Photos: only to attach photos, a video or a property paper to a listing.
- Location: not requested. Users type a pincode. A property page shows the listing's pin on Apple Maps.
- Push notifications: not used in this version.

PRIVACY POLICY
Linked from the sign-in screen and from the Account tab.
```

OWNER: check the shops and businesses a reviewer will see in Materials and Services. If any are placeholders or marked "(Demo)", decide whether they stay. Do not say they are real if they are not.

OWNER: try pincode 580020 on the live app first and make sure it shows something. If it doesn't, put a pincode that does into the notes.
