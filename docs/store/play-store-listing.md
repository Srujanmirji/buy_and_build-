# Play Console: store listing (Google)

**Status on 31 December 2026:** the text, the app icon, the feature graphic and the store contact details are in Play Console. Only the phone screenshots are left on this page.

Text and pictures: Play Console, then **Grow users > Store presence > Store listings** (some screens say Main store listing). Category, tags and contact details: **Store settings**, in the same menu. Google moves these menus; search the Console for the field name if it isn't there.

## Text

### App name (limit 30 characters, now 11)

```text
Buy N Build
```

### Short description (limit 80 characters, now 75)

```text
Homes to buy or rent, building material prices and local trades, in one app
```

### Full description (limit 4000 characters, now 2206)

```text
Buy N Build brings three things you need when you find, build or repair a home into one app: property, building materials and local trades. It is open to people anywhere in India. What you see in each place depends on who has listed there, and new listings are added as people join.

PROPERTIES
- Look for homes to buy or rent, PGs, plots and commercial spaces
- Filter by the things that matter to you and sort the results
- Open a listing to see its price, details, locality and any photos the owner added
- Save homes you like, and save a search to come back to
- Post your own property with photos and an optional video
- Contact the owner, agent or builder from the listing. You can see a limited number of phone numbers free each month

BUILDING MATERIALS
- Browse materials, then enter your pincode to see which sellers serve it
- Where prices are available, compare estimated price ranges including GST
- Send an enquiry to the sellers you choose, with the quantity and a short note
- The seller can call you back. You agree the price and everything else with them directly

LOCAL TRADES
- Browse the directory for architects, contractors, electricians and plumbers
- Open a business page to read what they say about their work
- Ask for the business's number and call them yourself
- Run a business in one of these trades? List it from the app

YOUR NUMBER, YOUR CHOICE
- Browse without an account. You sign in with your mobile number to contact people, save or post
- Phone numbers are not shown on public listings. Someone signed in has to ask for them
- When you ask for a number, or send a seller an enquiry, that person or business gets your number, and your name if you have added it, so they can call you back
- Report a property, a business page or a buyer requirement, or block the person behind it
- Delete your account at any time from the You tab

Buy N Build connects you with owners, agents, sellers and businesses. It is not a party to your deal, and you cannot order or pay in the app. Prices shown for materials are estimates. Check the property, the papers, the price and the work for yourself before you pay anyone.

For people aged 18 and over.

Questions: support@buynbuild.in
```

## Store settings

| Field            | Answer                                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App or game      | App                                                                                                                                                              |
| Free or paid     | Free                                                                                                                                                             |
| Category         | House & Home. Do not choose Social or Dating: those categories bring extra child safety requirements                                                             |
| Tags             | Up to five. Choose only ones that clearly fit, from the list Play Console offers                                                                                 |
| Package name     | `in.buynbuild.app`                                                                                                                                               |
| Default language | English (India), `en-IN`                                                                                                                                         |
| Countries        | India                                                                                                                                                            |
| Contact email    | `support@buynbuild.in`. It receives mail                                                                                                                         |
| Contact phone    | Optional on this page. The company's developer account does need a phone number, and Google shows that one publicly. See `README.md`, "The company Play account" |
| Website          | `https://www.buynbuild.in`                                                                                                                                       |
| Privacy policy   | `https://www.buynbuild.in/privacy`                                                                                                                               |

Google's help page confirms all three limits: name 30, short description 80, full description 4,000.

## Graphics

The app icon and the feature graphic are made and uploaded. These are the two files:

- `images/play-icon-512.png`: the app's own icon. It is a plain full square because Google adds the rounded corners and the shadow.
- `images/play-feature-graphic-1024x500.png`: the name, "Homes, materials and local trades", and three houses for Homes, Materials and Services.

To change one, edit the HTML file beside it, then follow the note at the top of `images/render.mjs`. **The phone screenshots are still to take.**

| What              | Size                                                                                                          | Format                                                    | How many                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| App icon          | 512 x 512 px                                                                                                  | 32-bit PNG, up to 1 MB (1024 KB)                          | 1. Done                                                                                                          |
| Feature graphic   | 1024 x 500 px                                                                                                 | JPEG, or 24-bit PNG with no transparency                  | 1. Done                                                                                                          |
| Phone screenshots | Each side 320 to 3,840 px. The long side can't be more than 2.3 times the short side. Use 1080 x 1920 upright | JPEG, or 24-bit PNG with no transparency, up to 8 MB each | 2 to 8. Make at least 4 at this size: Google asks for that before it will recommend an app in its larger formats |

Which screens to take, and the iPhone sizes, are in `README.md`, "Screenshots for both stores".

Write a short description (alt text, up to 140 characters) for each picture, for example "Property search results with price and size". For the feature graphic:

```text
Buy N Build: homes, materials and local trades, shown as three houses on orange
```

Google's rules for these pictures, checked 23 December 2026: [preview assets](https://support.google.com/googleplay/android-developer/answer/9866151), [icon design](https://developer.android.com/distribute/google-play/resources/icon-design-specifications) and [metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842).
