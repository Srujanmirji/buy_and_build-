# DESIGN — Mobile App

The app's design system and every design decision behind it, in one place. The
designs themselves live on the design canvas:
[Buy N Build App](https://claude.ai/artifact/LUkeMkarkxY8n6a3XAYDLk), page
**Redesign v2** (private until shared from its Share menu).

**How this file is kept.** Every approved screen and every design decision gets a
dated line in the [Decision log](#decision-log) the same day, newest first,
including what was rejected and why. A decision that reverses an earlier one says
so and leaves the earlier entry in place. If the canvas and this file disagree,
this file wins and the canvas gets fixed.

---

## Status

Design first on the canvas, approved screen by screen, then built in this app.
Each screen is drawn four times: iPhone light and dark (390×844), Android light
and dark (412×915). Tablet and desktop follow the phone screens.

| #   | Screen                                  | Design                        | Built |
| --- | --------------------------------------- | ----------------------------- | ----- |
| 1   | Home                                    | Approved 2026-11-19           | —     |
| 2   | Property discovery                      | Approved 2026-11-19           | —     |
| 3   | Property search and filters             | Drawn, awaiting approval      | —     |
| 4   | Property listing cards                  | —                             | —     |
| 5   | Property details                        | —                             | —     |
| 6   | Image gallery                           | —                             | —     |
| 7   | Contact owner and enquiry flow          | —                             | —     |
| 8   | Post property wizard                    | —                             | —     |
| 9   | Seller dashboard                        | —                             | —     |
| 10  | My listings                             | —                             | —     |
| 11  | Leads and enquiries                     | —                             | —     |
| 12  | Saved properties                        | —                             | —     |
| 13  | Profile and account settings            | —                             | —     |
| 14  | Materials marketplace                   | —                             | —     |
| 15  | Material product details                | —                             | —     |
| 16  | Cart and checkout                       | —                             | —     |
| 17  | Home services discovery                 | —                             | —     |
| 18  | Service provider profiles               | —                             | —     |
| 19  | Orders and delivery tracking            | —                             | —     |
| 20  | Notifications                           | —                             | —     |
| 21  | Sign-in with mobile OTP                 | —                             | —     |
| 22  | Empty, loading and error states         | —                             | —     |
| —   | Delivery Live Activity (Dynamic Island) | Drawn (round 1), fixed to HIG | —     |
| —   | Account deletion (store requirement)    | —                             | —     |

---

## Platform rules we design against

Checked against the official pages on 2026-11-19. **Must** = a store review or
policy rule; **should** = platform guidance. Re-check before a release; these
pages change.

| Rule                                                                                                                                                                                     | Kind   | Source                                                                                                                                           | What it means here                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apps that let people create an account must let them delete it in the app                                                                                                                | Must   | [App Review 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)                                         | Account › Delete account. **Not built yet** (none found in the app or API). Google Play has a similar rule — its page did not load, **unverified**.                                                                                                                             |
| Unlocking features or subscriptions must use in-app purchase                                                                                                                             | Must   | [App Review 3.1.1](https://developer.apple.com/app-store/review/guidelines/#payments)                                                            | On iOS, Premium (number reveals) and BnB Assured use Apple IAP. Materials are physical goods, so Razorpay stays ([3.1.3(e)](https://developer.apple.com/app-store/review/guidelines/#payments)). Google Play billing for digital goods: **unverified**, needs a business check. |
| Don't copy another app's UI                                                                                                                                                              | Must   | [App Review 4.1](https://developer.apple.com/app-store/review/guidelines/#copycats)                                                              | References (Flipkart, 99acres, the client's mock) give patterns only, never their look.                                                                                                                                                                                         |
| A tab bar is for navigation, not actions                                                                                                                                                 | Should | [HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)                                                          | No "Post" tab — see Sell.                                                                                                                                                                                                                                                       |
| Don't hide or swap tabs; it makes the app feel unstable                                                                                                                                  | Should | HIG: Tab bars; [Android: Navigation bar](https://developer.android.com/develop/ui/compose/components/navigation-bar) ("consistent destinations") | One tab bar on every screen.                                                                                                                                                                                                                                                    |
| Liquid Glass is for the navigation and control layer only, used sparingly                                                                                                                | Should | [HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials)                                                        | Only the iPhone tab bar is translucent. Cards and content stay solid.                                                                                                                                                                                                           |
| Live Activities: defined start and end under 8 hours, no ads, compact is two pieces around the camera, minimal fits 28pt, logo without a container, nothing sensitive on the Lock Screen | Should | [HIG: Live Activities](https://developer.apple.com/design/human-interface-guidelines/live-activities)                                            | Delivery tracking only.                                                                                                                                                                                                                                                         |
| Edge-to-edge, system bars respected                                                                                                                                                      | Should | [Android: Edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge)                                                      | Already on in `app.json` (`edgeToEdgeEnabled`).                                                                                                                                                                                                                                 |

Pages that could not be read (JavaScript-only): Google Play's account-deletion
help page, Play billing policy, m3.material.io. Material decisions below rely on
developer.android.com instead.

---

## Navigation

**Bottom bar, the same on every screen:** Home · Search · Sell · Saved · Account.

- **Sell** is a seller hub: post a property, my listings, leads and views. It is a
  place, so it belongs in the tab bar; "Post" would be an action.
- **Search** is a tab, as the client's brief asks. (Apple also allows a search tab
  at the trailing end; we keep the brief's order.)
- Screens pushed from a tab keep that tab selected (Property discovery keeps Home).
- Properties, Materials and Services are entered from the three tiles on Home.
- Cart is a header icon with a count inside Materials, not a tab.
- Filter and search state lives in the URL (project rule), so results can be
  shared and Back restores them.

|                     | iPhone                                                                               | Android                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Tab bar             | System tab bar: floating capsule, 62pt, 16pt from the edges and 24pt from the bottom | Material 3 navigation bar: full width, 80dp plus the gesture inset, on the warm-grey surface |
| Selected tab        | 12% orange tint (18% in dark), ink label, orange icon                                | 64×32dp pill indicator `#FFDCC8` (dark `#4A2512`), ink label                                 |
| Back                | Chevron with the previous screen's name                                              | Arrow in the top app bar; predictive back gesture                                            |
| Sheets              | System sheet with a grabber, Reset · title · close                                   | Modal bottom sheet, 28dp top corners, drag handle, "Clear all" text button                   |
| Choice of deal type | System segmented control                                                             | Material 3 segmented buttons with a tick                                                     |
| Chips               | 40pt pills; selected = orange fill                                                   | 32dp filter chips (48dp touch) with 8dp corners; selected = tinted with a tick               |
| Switches            | iOS switch, orange when on                                                           | Material 3 switch with a tick on the thumb                                                   |
| Icons               | SF Symbols when built                                                                | Material Symbols when built                                                                  |

---

## Tokens

### Light

| Token                   | Hex                   | Use                                                               | Contrast                         |
| ----------------------- | --------------------- | ----------------------------------------------------------------- | -------------------------------- |
| Ground                  | `#FFFFFF`             | Page background                                                   | —                                |
| Surface                 | `#F5F3F0`             | Tiles, search fields, Android nav bar                             | —                                |
| Line                    | `#E8E4DF`             | Borders, dividers, outlined chips                                 | —                                |
| Ink                     | `#0A2936`             | Text                                                              | 14.9:1 on white                  |
| Muted                   | `#526575`             | Secondary text                                                    | 6.0:1 on white, 5.5:1 on surface |
| Orange                  | `#FF5A00`             | Primary button and selected chip fill, always with `#001722` text | 5.9:1                            |
| Orange text             | `#B83D00`             | Links, "See all", selected icons                                  | 5.7:1 on white, 5.1:1 on surface |
| Verified                | `#DCFCE7` / `#166534` | Verified badge background / text                                  | 6.5:1                            |
| Android chip outline    | `#C9C3BC`             | Unselected filter chip border                                     | —                                |
| Android control outline | `#83949C`             | Text fields, switch off                                           | 3.1:1 (non-text)                 |

### Dark

| Token         | Hex                                          | Use                                   | Contrast  |
| ------------- | -------------------------------------------- | ------------------------------------- | --------- |
| Ground        | `#0B1A24`                                    | Page background                       | —         |
| Card          | `#12242F`                                    | Cards, tiles, sheets, Android nav bar | —         |
| Input         | `#172C38`                                    | Search fields and inputs              | —         |
| Line          | `#24394A`                                    | Borders                               | —         |
| Text          | `#F2F5F7`                                    | Text                                  | 16.2:1    |
| Muted         | `#9FB3BF`                                    | Secondary text                        | 6.6–8.2:1 |
| Orange        | `#FF5A00`                                    | Unchanged, with `#001722` text        | 5.9:1     |
| Orange text   | `#FF8A4C`                                    | Links                                 | 6.8–7.6:1 |
| Selected tint | `#3A2116` / Android `#4A2512` with `#FFDCC8` | Selected tab and chip                 | —         |
| Verified      | `#0F3B24` / `#86EFAC`                        | Verified badge                        | 9.0:1     |

**Photos under text** (Home header): a top-to-bottom scrim, 62% → 40% → 74% of
`#06121A`, keeps white text at 5.3:1 or better over any photo.

**iPhone tab bar glass:** white at 88% (dark: `#12242F` at 88%) with a 24px blur.
At 88% every label stays 4.5:1+ and every icon 3:1+ even over a dark photo; at
78% the selected orange label failed, which is why selected labels are ink.

### Type and shape

- **Manrope** for headings and prices (800), **Inter** for everything else, as on
  the website. iPhone: large title 30, section 18, body 15–16, caption 12–13.
  Android: title 28, section 20, body 16, caption 12–14. All text must scale with
  the system text size; rows that cannot fit at the largest sizes wrap or scroll.
- **Corners:** iPhone cards 16, sheets 26, controls 12, chips full. Android cards
  12, sheets 28, chips 8, buttons full.
- **Touch targets:** 44pt on iPhone, 48dp on Android, minimum.
- **Shadow** only on floating layers (tab bar, sheets). Cards sit flat.

### Not reconciled yet

`src/lib/theme.ts` today uses `action: '#BD4000'` with **white** text and a
cream-green page `#F8FAF7`. The approved design uses `#FF5A00` with **dark** text
on white, as the website's marketplace does. Decide which one wins when the first
screen is built, then update `theme.ts` and this file together.

---

## Content rules

- **No star ratings on properties.** Properties have no reviews in the product.
  Service providers do, so their ratings stay.
- **No invented discounts or "was" prices.** Each seller sets one price.
- **No "10 minute delivery".** The platform delivers with its own team; nothing
  supports a time promise.
- **Locked phone numbers are absent, not hidden.** The listing shows a lock and
  "Reveal number" with the free allowance left (5 a month); the number arrives
  only after `POST /leads/reveal` (project rule).
- **Services use "I'm interested"**, not booking or prices. The business sees
  counts, services and areas, never the person.
- **Counts come from the API.** Where a mock shows "248 homes", that is sample
  data. Locality rows show no counts until the API returns real ones.
- **Sample content on the canvas** (listings, prices, names) is never shipped and
  never used in store screenshots (App Review 2.3).

---

## Decision log

Newest first.

**2026-11-19 — Screen 3, Search and filters, drawn.** Results under the Search tab:
deal chips, quick filters, "Filters · 3", result count with sort, large photo
cards (verified badge, save heart, photo count, no ratings). Filters open in a
sheet: rent range, bedrooms, type, furnishing, verified-only and photos-only
switches, "Show N homes". Awaiting approval.

**2026-11-19 — Screen 2, Property discovery, approved.** Pushed from Home (Home
tab stays selected). Deal switch Buy · Rent · PG · Commercial changes budgets and
types below it; PG shows who it is for and meals, matching fields the product
stores. Budget, type and locality open Search pre-filtered.

**2026-11-19 — Screen 1, Home, approved.** From the client's reference: photo
header with "Find your place. Build your future." and search inside it, deal
chips, Properties/Materials/Services tiles, "New in Dharwad" cards.

**2026-11-19 — Redesign v2 replaces round 1.** The client supplied a full brief
(22 screens, iPhone, Android, tablet, desktop) and a reference mock. Ground is
now white with warm-grey surfaces; the cream ground is dropped. Round-1 screens
stay on the canvas page "Round 1" for reference.

**2026-11-19 — Bottom bar: Home · Search · Sell · Saved · Account.** The brief
asked for a Post tab; Apple says tabs are for places, not actions, so Sell is a
seller hub instead. Chosen by the client.

**2026-11-19 — Design first, then code.** Each screen is approved on the canvas
before it is built. Chosen by the client.

**2026-11-19 — Platform audit.** Screens checked against Apple's HIG and App
Review Guidelines and Android's docs. Found two store blockers (no in-app account
deletion; iOS digital purchases must use IAP) and that per-section tabs conflict
with both platforms. Every later decision cites the rule it follows.

**2026-11-19 — Reversed: one stable tab bar.** Per-section tabs (below) were
replaced after the audit: Apple ("don't hide or disable tab bar buttons") and
Android ("consistent destinations") both advise against them. The section switch
stays inside the screens.

**2026-11-19 — Rejected: a colour per section.** Blue for Properties, orange for
Materials, green for Services was built and rejected by the client. One orange
theme everywhere.

**2026-11-19 — Tried: per-section bottom tabs** (Flipkart-style). Reversed the
same day, see above.

**2026-11-19 — Live Activity for delivery tracking only.** Compact = truck left of
the camera, "On the way" right; minimal = truck in a circle; expanded and Lock
Screen show order, items and four steps. No address on the Lock Screen. Ends on
delivery. Its interface must be SwiftUI (WidgetKit); the rest of the app stays
React Native. Needs push updates from the server, which do not exist yet.

**2026-11-19 — No SwiftUI rewrite.** The app shares contracts, formatting and
rules with the website and must ship on Android; React Native stays.

**2026-11-19 — Dark theme.** Deep navy ground, orange unchanged; every text pair
checked at 4.5:1 or better (palette above).

**2026-11-19 — Services keep "I'm interested"; "10 minute delivery" dropped.**
Chosen by the client after seeing mocks that showed booking and a time promise.

**2026-11-19 — Listing "Call" becomes "Reveal number".** Contact gating rule.

---

## Open

- Reconcile `theme.ts` with the approved tokens (see Tokens).
- Account deletion screen: design and build (store blocker).
- iOS upgrade screens must use Apple IAP: design with the system purchase sheet.
- A logo mark without a container, for the Live Activity.
- Confirm whether Expo 57's native tabs give the iPhone tab bar Liquid Glass.
- Verify Google Play's account-deletion and billing rules.
