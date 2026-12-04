# Mobile app design audit — 2026-11-19

Pre-release audit of the approved v2 designs on the
[design canvas](https://claude.ai/artifact/LUkeMkarkxY8n6a3XAYDLk) (private). The
decisions behind each screen are in [DESIGN.md](DESIGN.md).

**This is a design audit.** It can't confirm backend behaviour, security, legal
compliance or App Store acceptance. Anything that depends on the build is marked
**Needs build check**, and anything that needs a person's judgement is marked
**Needs human review**.

## Scope

- **Screens:** 22 phone screens, the delivery Live Activity, and the tablet split
  view, so 24 designs in all.
- **Boards:** 96 (iPhone and Android, light and dark; iPad and Android tablet,
  light and dark).
- **Method:** every board's markup was checked by a script (`audit.py` in the
  design scratchpad). It covers:
  - the size of every tappable element
  - the accessible name on every icon-only control
  - a visible focus style
  - Reduce Motion guards on animations
  - where blur and glass are used
  - the contrast of every colour pair the design tokens use
- **Rules checked:** official Apple and Google documents, fetched on 2026-11-19.
  - Apple: [HIG Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) (44×44 pt hit region), [HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) (Liquid Glass), [HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [HIG Live Activities](https://developer.apple.com/design/human-interface-guidelines/live-activities), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).
  - Android: the 48 dp touch target is from Android's accessibility guidance. It wasn't fetched again in this pass, because m3.material.io needs JavaScript to read.

## Results

|                                            | Count          |
| ------------------------------------------ | -------------- |
| Designs inspected                          | 24 (96 boards) |
| Issues found                               | 30             |
| Fixed in the designs now                   | 5              |
| Open: need building or backend work        | 12             |
| Open: recommendations accepted or deferred | 9              |
| Open: need human or legal review           | 4              |

## Issues

Severity: **CRITICAL**, **HIGH**, **MEDIUM**, **LOW**.
Type: **Violation** (breaks an official rule), **Rec.** (recommendation),
**Build** (needs build check), **Review** (needs human review).

### Store blockers and build work

| #   | Screen · component                             | Issue                                                                                                                                                                                                                                          | Rule                                                                                              | Sev.     | Type          | Status                                                                                                                  |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | 13 Account · Delete account                    | Designed (explain, then confirm by OTP), but no delete API exists.                                                                                                                                                                             | App Review 5.1.1(v): apps with account creation "must also offer account deletion within the app" | CRITICAL | Build         | Fixed 2026-12-04: built in app, website and API                                                                         |
| 2   | 7 Contact, 13 Account · Premium                | On iPhone, Premium (more reveals) is a digital unlock and must be an in-app purchase. The design says "Paid through the App Store", but IAP isn't built.                                                                                       | App Review 3.1.1                                                                                  | CRITICAL | Build         | Open                                                                                                                    |
| 3   | 5 Details, 7 Contact · Ask a question          | Kept as planned, but no enquiry API exists. A button that does nothing at launch is incomplete.                                                                                                                                                | App Review 2.1                                                                                    | HIGH     | Build         | Open: hide at launch until the API ships                                                                                |
| 4   | Listings, pro profiles, ratings · user content | Report exists on listings and businesses, and admin moderation exists. There's no way to **block** a user, and the in-app contact details need checking.                                                                                       | App Review 1.2: filtering, reporting, **blocking**, published contact info                        | HIGH     | Build, Review | Open                                                                                                                    |
| 5   | 20 Notifications · inbox                       | The server stores notifications, but no endpoint serves them.                                                                                                                                                                                  | App Review 2.1                                                                                    | HIGH     | Build         | Open                                                                                                                    |
| 6   | Live Activity                                  | Design follows the HIG. It needs ActivityKit (SwiftUI/WidgetKit) and push updates, which don't exist yet.                                                                                                                                      | HIG Live Activities                                                                               | HIGH     | Build         | Open                                                                                                                    |
| 7   | All iOS screens · tab bar, nav bars            | The canvas imitates Liquid Glass with CSS blur. Real Liquid Glass comes only from system components (tab bar, navigation bar, glass button styles). A custom JavaScript bar won't get it. Whether Expo's native tabs support it is unverified. | HIG Materials: Liquid Glass is "a distinct functional layer for controls and navigation"          | HIGH     | Build         | Open: build with system components                                                                                      |
| 8   | All screens · text size                        | Canvas sizes are fixed pixels. Fixed-height chips and buttons could clip at large Dynamic Type or font scale.                                                                                                                                  | HIG Typography / Accessibility                                                                    | HIGH     | Build         | Open: use text styles that scale (UIFontMetrics with Manrope/Inter; Android sp), and minimum heights, not fixed heights |
| 9   | All screens · VoiceOver and TalkBack           | Every icon-only control has a label in the markup (the script found none missing). Reading order and announcements still need testing on a device.                                                                                             | HIG Accessibility                                                                                 | MEDIUM   | Build         | Open                                                                                                                    |
| 10  | Analytics and tracking                         | No tracking is designed, so no ATT prompt. If any analytics or ads SDK tracks across apps, ATT and privacy labels are needed.                                                                                                                  | App Review 5.1.2                                                                                  | MEDIUM   | Build, Review | Open                                                                                                                    |
| 11  | 8 Post · photos                                | Use the system photo picker (no photo permission needed), not full library access.                                                                                                                                                             | Permissions guidance                                                                              | LOW      | Build         | Open                                                                                                                    |
| 12  | Android · back gesture                         | Predictive back needs implementation and testing.                                                                                                                                                                                              | Android navigation                                                                                | LOW      | Build         | Open                                                                                                                    |

### Design issues

| #   | Screen · component                                                                                                                               | Issue                                                                                                                                                                          | Rule                                                | Sev.   | Type      | Status                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | ------ | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 13  | Home, Discover, Search, Gallery, Contact, Leads, Services, Post, Details, iPad · chips, location button, rating link, quick questions, iPad tabs | Hit regions were 22–40 pt on iPhone.                                                                                                                                           | HIG Buttons: hit region "at least 44x44 pt"         | HIGH   | Violation | **Fixed**: all 44 pt                                                                                                          |
| 14  | Android boards · text buttons, location, Track order                                                                                             | Touch targets were 24–44 dp.                                                                                                                                                   | Android accessibility: 48 dp                        | HIGH   | Violation | **Fixed**: all 48 dp                                                                                                          |
| 15  | Android boards · chip and field outlines                                                                                                         | Light chip outline #C9C3BC was 1.75:1, and dark outline #4A6170 was 2.72:1.                                                                                                    | WCAG 2.2 1.4.11 (3:1 for component boundaries)      | MEDIUM | Violation | **Fixed**: #83949C (3.14:1) and #61798A (3.88:1 on ground, 3.49:1 on cards)                                                   |
| 16  | 8 Post · photo tiles                                                                                                                             | Cover and remove were behind a long-press only, a hidden gesture.                                                                                                              | HIG Gestures: don't rely on hidden gestures alone   | MEDIUM | Violation | **Fixed**: tap opens photo options                                                                                            |
| 17  | 13 Account and others · touch audit                                                                                                              | The script itself (`audit.py`, `fix_a11y.py`) is now re-runnable after any board is regenerated.                                                                               | —                                                   | LOW    | Process   | **Fixed**                                                                                                                     |
| 18  | iPhone · filled fields and chip borders                                                                                                          | The light field fill is 1.11:1 against white, and the chip border 1.27:1. Chips are identified by their text and fields by visible labels, so this matches iOS system styling. | WCAG 1.4.11                                         | MEDIUM | Rec.      | Deferred: build with system UITextField/UISearchBar styles; add a 1 px #83949C border if testing shows people miss the fields |
| 19  | All screens · bottom tabs                                                                                                                        | The tabs change with the section. This was the user's decision on 2026-11-19, knowing it goes against the guidance. Not a store rule.                                          | HIG Tab bars; Android "consistent destinations"     | MEDIUM | Rec.      | Accepted deviation                                                                                                            |
| 20  | Details, Gallery, Product, Pro · photo overlay buttons                                                                                           | Custom glass circles over photos. In the build, use the system glass button style, sparingly.                                                                                  | HIG Materials: "Use Liquid Glass effects sparingly" | MEDIUM | Rec.      | Open (build)                                                                                                                  |
| 21  | All screens · icons                                                                                                                              | Custom line icons instead of SF Symbols on iOS and Material Symbols on Android. System symbols scale with text and match the platform.                                         | HIG Icons / SF Symbols                              | MEDIUM | Rec.      | Open: switch in the build, keeping the same metaphors                                                                         |
| 22  | Segmented controls (Discover, Post, Mine, section switch)                                                                                        | 32 pt tall, which is the system control's own size.                                                                                                                            | HIG Segmented controls                              | LOW    | Rec.      | Accepted: build with UISegmentedControl; Android already uses 48 dp segmented buttons                                         |
| 23  | Search tab placement (iPhone)                                                                                                                    | iOS 26 lets search sit at the trailing end of the tab bar. We keep the brief's order.                                                                                          | HIG Tab bars                                        | LOW    | Rec.      | Accepted                                                                                                                      |
| 24  | Android · colour                                                                                                                                 | No dynamic colour; brand colours are used. Material 3 allows that.                                                                                                             | M3 colour                                           | LOW    | Rec.      | Accepted                                                                                                                      |
| 25  | iPad · tab bar                                                                                                                                   | iPadOS can turn the top tab bar into a sidebar. Not designed yet.                                                                                                              | HIG Tab bars                                        | LOW    | Rec.      | Deferred                                                                                                                      |
| 26  | Dark dividers                                                                                                                                    | #24394A is 1.48:1, used only for dividers, not component boundaries.                                                                                                           | WCAG 1.4.11 (decorative is exempt)                  | LOW    | Rec.      | Accepted                                                                                                                      |

### Originality and legal

| #   | Area                                  | Issue                                                                                                                                                                                                                                                   | Sev.   | Type   | Status                                    |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ----------------------------------------- |
| 27  | Sample content                        | Real brand names (UltraTech, Jindal Panther, Finolex, Century, Asian Paints) appear in sample products. They must not appear in store screenshots or marketing without permission.                                                                      | HIGH   | Review | Open                                      |
| 28  | Photos on the canvas                  | The image blobs came from the project's assets. Their licences aren't recorded.                                                                                                                                                                         | HIGH   | Review | Open: confirm rights before any store use |
| 29  | Home section tiles and section switch | Inspired by the client's own reference and a common marketplace pattern (the user mentioned Flipkart's section switch). The layout, tokens and copy are original, with no copied assets. Flagged for a person to compare, not as an infringement claim. | LOW    | Review | Open                                      |
| 30  | Metadata                              | Screenshots must show real app behaviour and say which features are paid (Premium).                                                                                                                                                                     | MEDIUM | Review | Open (App Review 2.3 and 2.3.2)           |

## Verified with evidence

- **Text contrast:** all 22 text colour pairs used by the tokens are 4.5:1 or
  better in light and dark (lowest is muted on surface, 5.45:1).
- **Accessible names:** every icon-only control has one (script result: 0
  missing).
- **Reduce Motion:** every animation (skeleton pulse, payment spinner) is
  guarded.
- **Focus:** every board has a visible keyboard focus style.
- **Glass:** blur is used only on the floating tab bars, sheet scrims and
  Lock Screen surfaces (38 boards). There's no glass on cards or content.
- **Account sign-in:**
  - Sign in with Apple is **not required**. The app uses its own phone OTP,
    not a third-party or social login (App Review 4.8).
  - Browsing works without an account (5.1.1(v)).
- **Privacy policy:** linked in the app, on sign-in and under Account › Legal
  (5.1.1(i)).
- **Live Activity:**
  - The compact view sits in two pieces around the camera, and the minimal view
    fits the circle.
  - It shows no address or delivery code, and it ends at delivery (HIG Live
    Activities).
- **Payments:** building materials are physical goods paid through Razorpay,
  which Apple allows (3.1.3(e)).

## Not verified

- Google Play's account-deletion and billing rules, Material 3 component specs,
  and Android 16 Live Updates styling. Their official pages need JavaScript and
  couldn't be read in this pass.
- Actual App Store and Play acceptance. **Nothing in this audit guarantees it.**

---

# Correction pass — 2026-11-19

The report above is the checklist. This pass changed only what needed changing.
The palette, type, layouts, navigation and section tabs are all preserved. The
canvas is republished: all 96 boards, version 124.

## Status of all 30 findings

Statuses:

- **FIXED:** corrected and checked in the design.
- **NEEDS DEVELOPMENT:** needs native or backend work.
- **NEEDS HUMAN REVIEW:** needs legal, licensing or human judgement.
- **ACCEPTED DEVIATION:** kept on purpose, with the reason recorded.

A visual change alone never counts as FIXED when the feature behind it doesn't exist yet.

| #   | Finding                            | Status                              | What was done / what's needed                                                                                                                                                                                                           |
| --- | ---------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Account deletion                   | NEEDS DEVELOPMENT                   | The design is kept: explain, then confirm by OTP. Needs `DELETE /v1/auth/me` (or similar) to delete the account, take listings down, revoke sessions, and keep only the records the law requires. Then a confirmation screen.           |
| 2   | Premium on iPhone                  | NEEDS DEVELOPMENT                   | The Premium card and "Paid through the App Store" line are kept. Needs StoreKit 2 products, server validation of App Store transactions, restore purchases, and a check that Razorpay is never offered for Premium on iOS.              |
| 3   | Ask a question                     | FIXED in design · NEEDS DEVELOPMENT | The button now has a launch flag, `askEnabled`, which is **off by default**, so Details and Contact ship without it. Turn it on only when the enquiry API exists.                                                                       |
| 4   | User content (App Review 1.2)      | FIXED in design · NEEDS DEVELOPMENT | Added **Block this buyer** to the Leads sheet. "Report this listing" and "Report this business" became **Report or block**. Needs block and report endpoints, moderation response times, and published contact info (Help and support). |
| 5   | Notifications inbox                | NEEDS DEVELOPMENT                   | Needs `GET /v1/notifications` (paged) and `POST /v1/notifications/read`. The design is unchanged.                                                                                                                                       |
| 6   | Live Activity                      | NEEDS DEVELOPMENT                   | Design is ready. Needs ActivityKit in a WidgetKit extension, with the state as `{status, slot, sellerName}` only. It's updated by APNs push from the delivery events and ended at `delivered`.                                          |
| 7   | Liquid Glass                       | NEEDS DEVELOPMENT                   | The CSS blur is now specified as native components; see "Liquid Glass" below.                                                                                                                                                           |
| 8   | Dynamic Type                       | FIXED in design · NEEDS DEVELOPMENT | Every tappable element now uses `min-height` instead of a fixed `height`, so it grows with larger text. The text-style mapping is below. It needs testing at the largest accessibility sizes on a device.                               |
| 9   | VoiceOver and TalkBack             | NEEDS DEVELOPMENT                   | The markup checks pass (labels, focus, live regions). The device test plan is below.                                                                                                                                                    |
| 10  | Tracking and ATT                   | NEEDS HUMAN REVIEW                  | No tracking is designed. If any SDK tracks across apps, add the ATT prompt and matching privacy labels before release.                                                                                                                  |
| 11  | Photo access                       | NEEDS DEVELOPMENT                   | Use PHPickerViewController on iOS (no library permission needed) and the Android photo picker. In Expo, `expo-image-picker` provides both.                                                                                              |
| 12  | Android predictive back            | NEEDS DEVELOPMENT                   | Set `android:enableOnBackInvokedCallback="true"` and handle back with `OnBackPressedCallback` (or `OnBackInvokedCallback` on Android 16 and later), following Android's predictive-back guide.                                          |
| 13  | iPhone 44 pt hit regions           | FIXED                               | Every iPhone hit region is at least 44 pt, checked by script on every iPhone and iPad board.                                                                                                                                            |
| 14  | Android 48 dp targets              | FIXED                               | Every Android touch target is at least 48 dp, checked on every Android board.                                                                                                                                                           |
| 15  | Android outline contrast           | FIXED                               | #83949C (3.14:1) and #61798A (3.88:1).                                                                                                                                                                                                  |
| 16  | Hidden long-press                  | FIXED                               | Tap opens photo options.                                                                                                                                                                                                                |
| 17  | Re-runnable checks                 | FIXED                               | `audit.py` and `fix_a11y.py`.                                                                                                                                                                                                           |
| 18  | iPhone field and chip boundaries   | ACCEPTED DEVIATION                  | Matches iOS system field styling. Every field has a visible label, and chips are identified by their text. Revisit if usability testing shows people miss the fields.                                                                   |
| 19  | Tabs change per section            | ACCEPTED DEVIATION                  | The user's decision, recorded in DESIGN.md. It goes against the guidance but isn't a store rule.                                                                                                                                        |
| 20  | Photo overlay buttons              | NEEDS DEVELOPMENT                   | Build them as system glass buttons; see below.                                                                                                                                                                                          |
| 21  | Icons                              | NEEDS DEVELOPMENT                   | Use SF Symbols on iOS and Material Symbols on Android; the map is below.                                                                                                                                                                |
| 22  | 32 pt segmented controls           | ACCEPTED DEVIATION                  | This is the system control's own size. Build with UISegmentedControl and M3 segmented buttons.                                                                                                                                          |
| 23  | Search tab position                | ACCEPTED DEVIATION                  | Kept in the brief's order.                                                                                                                                                                                                              |
| 24  | No dynamic colour on Android       | ACCEPTED DEVIATION                  | Brand colours keep the identity; Material 3 allows this.                                                                                                                                                                                |
| 25  | iPad sidebar                       | ACCEPTED DEVIATION                  | The top tab bar stays. Adopt the system sidebar later if the iPad gets more than five destinations.                                                                                                                                     |
| 26  | Dark dividers                      | ACCEPTED DEVIATION                  | Decorative only.                                                                                                                                                                                                                        |
| 27  | Real brand names in sample content | NEEDS HUMAN REVIEW                  | Use invented or licensed names in any store screenshot.                                                                                                                                                                                 |
| 28  | Photo licences                     | NEEDS HUMAN REVIEW                  | Confirm rights for every image, or replace them.                                                                                                                                                                                        |
| 29  | Section switch similarity          | NEEDS HUMAN REVIEW                  | The layout, tokens and copy are original. A person should compare it with the reference apps. This isn't an infringement claim.                                                                                                         |
| 30  | Store metadata                     | NEEDS HUMAN REVIEW                  | Screenshots must show real behaviour and mark Premium as paid.                                                                                                                                                                          |

**Totals:** 8 fixed in design (#3, #4 and #8 also need development) · 13 need development · 7 accepted deviations · 5 need human review. Nothing is
unresolved at the design level.

## Changes by screen

- **Every board:** tappable elements use minimum heights instead of fixed heights.
- **Home, Discover, Search, Gallery, iPad:** chips and the location button are at least 44 pt (iPhone) or 48 dp (Android).
- **Details (5), Contact (7):** "Ask a question" sits behind the `askEnabled` launch flag, off by default. On Details, "Report this listing" became "Report or block".
- **Leads (11):** added "Block this buyer" to the lead sheet. The chips are 44 pt.
- **Pro profile (18):** "Report or block this business".
- **Post wizard (8):** tap opens photo options; chips are 44 pt.
- **Android boards:** outlines changed to #83949C / #61798A, and all targets are 48 dp.
- **Live Activity, Android:** the Track order button is 48 dp.

## Liquid Glass: native component spec (iOS 26)

The canvas imitates glass with CSS blur. In the app, glass must come from these
system APIs, all checked in Apple's developer documentation on 2026-11-19:

| Element on the canvas                                                              | Build with                                                                                                    | Notes                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Floating tab bar (per-section sets)                                                | System tab bar via Expo Router native tabs (`expo-router/unstable-native-tabs` in SDK 54–57, per Expo's docs) | iOS draws Liquid Glass itself. Don't draw a custom bar. Swapping tab sets per section must be checked against the native tabs API.         |
| Navigation bars and back buttons (inline titles, large titles on Sell and Account) | UINavigationBar via the native stack                                                                          | Glass and the back button come from the system.                                                                                            |
| Photo overlay buttons (back, share, save on Details, Product, Pro and Gallery)     | `UIButton.Configuration.glass()`, or `.glassEffect()` in SwiftUI                                              | Only over photos. Keep the 44 pt hit region.                                                                                               |
| Primary actions (Contact owner, Pay, Add to cart)                                  | Solid brand fill, **not glass**                                                                               | Content-layer actions stay opaque, because the HIG reserves glass for the control layer. `prominentGlass()` is an option only on toolbars. |
| Sheets (filters, contact, lead, delete account)                                    | System sheet presentation with detents                                                                        | iOS styles the sheet. Don't add your own blur.                                                                                             |
| Cards, lists, text containers                                                      | Standard materials or solid surfaces                                                                          | **Never glass** ("Use Liquid Glass effects sparingly").                                                                                    |
| Live Activity                                                                      | ActivityKit with WidgetKit views                                                                              | The system supplies the materials.                                                                                                         |

Light and dark: system glass adapts on its own. Keep text on glass to system
label colours.

## Dynamic Type and text scaling

| Canvas size    | iOS text style (Manrope or Inter through `UIFontMetrics`) | Android                 |
| -------------- | --------------------------------------------------------- | ----------------------- |
| 28–34 headings | Large Title / Title 1                                     | `headlineMedium`, in sp |
| 20–24          | Title 2 / Title 3                                         | `titleLarge`            |
| 17–18          | Headline / Body (emphasised)                              | `titleMedium`           |
| 15–16          | Body                                                      | `bodyLarge`             |
| 13–14          | Subheadline / Footnote                                    | `bodyMedium`            |
| 11–12          | Caption 1 / Caption 2                                     | `labelMedium`           |

Rules for the build:

- Use minimum heights, never fixed heights, on anything with text.
- Let text wrap, and don't truncate prices or statuses.
- At accessibility sizes, horizontal rows (stat tiles, fact grid, chips) wrap to one column.

## Icons

| Canvas icon           | SF Symbol                                                    | Material Symbol  |
| --------------------- | ------------------------------------------------------------ | ---------------- |
| Home                  | `house`                                                      | `home`           |
| Search                | `magnifyingglass`                                            | `search`         |
| Sell                  | `house.badge.plus`-style; check the symbol exists before use | `add_home`       |
| Saved                 | `heart`                                                      | `favorite`       |
| Account               | `person.crop.circle`                                         | `account_circle` |
| Categories            | `square.grid.2x2`                                            | `grid_view`      |
| Cart                  | `cart`                                                       | `shopping_cart`  |
| Orders                | `shippingbox`                                                | `package_2`      |
| Interests             | `star`                                                       | `star`           |
| Phone                 | `phone`                                                      | `call`           |
| Share                 | `square.and.arrow.up`                                        | `share`          |
| Truck (Live Activity) | `truck.box`                                                  | `local_shipping` |

Check each symbol name in the SF Symbols app and Google Fonts before building.

## VoiceOver and TalkBack test plan

For every screen, on a device:

1. Swipe through with the screen reader.
   - The order should be: header, then main action, then content, then the tab bar.
   - Every control should announce its name, role and state (selected, pressed, unread).
2. Open and close every sheet. Focus should move into the sheet and come back to the control that opened it.
3. Check announcements:
   - The OTP code autofill, "Confirming your payment" and "Number shown" should be announced as live updates.
   - The progress steps should read as "done", "current step" or "not yet".
4. Turn on Reduce Motion: the skeleton pulse and spinner should stop.
5. Set the largest accessibility text size: nothing should clip or overlap.

## Compliance checklist

| Requirement                                       | Status                                                  |
| ------------------------------------------------- | ------------------------------------------------------- |
| HIG 44×44 pt hit regions                          | ✅ verified in design                                   |
| Android 48 dp targets                             | ✅ verified in design                                   |
| Text contrast of 4.5:1 or better (light and dark) | ✅ verified                                             |
| Component outlines of 3:1 or better (Android)     | ✅ verified                                             |
| Reduce Motion                                     | ✅ verified in markup                                   |
| Labels on icon controls                           | ✅ verified in markup · device test pending             |
| Liquid Glass only on the control layer            | ✅ in design · native build pending                     |
| Account deletion in the app (5.1.1(v))            | ✅ built 2026-12-04                                     |
| IAP for Premium on iOS (3.1.1)                    | ❌ needs StoreKit                                       |
| No dead features at launch (2.1)                  | ✅ Ask is behind a flag · notifications inbox needs API |
| User-content safeguards (1.2)                     | ⚠️ designed · needs block and report backend            |
| Sign in with Apple (4.8)                          | ✅ not required (own phone login)                       |
| Privacy policy in the app (5.1.1(i))              | ✅                                                      |
| ATT (5.1.2)                                       | ⚠️ only if tracking is added                            |
| Store screenshots and metadata (2.3)              | ⚠️ needs human review                                   |

**No App Store or Play approval is guaranteed.**
