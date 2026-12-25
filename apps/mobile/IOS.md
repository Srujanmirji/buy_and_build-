# iOS track — the app owner

Buy N Build is **one shared Expo / React Native app**, in `apps/mobile`. Two
people build it at once:

|                    | You (this file)                                                                           | Teammate ([ANDROID.md](ANDROID.md))                              |
| ------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Foundations        | Theme, shared components, navigation, section tab bars                                    | Reviews the foundations; Android checks                          |
| Shared screens     | **Properties** (screens 1–13) and **Account**                                             | **Materials** and **Services** (14–20)                           |
| Platform-only work | SwiftUI controls (Expo UI), Liquid Glass, Apple in-app purchase, Live Activity, App Store | Material 3 details, predictive back, Play billing and Play Store |
| Backend            | Account deletion, App Store purchase checks, notifications inbox, push, blocking          | Cashfree payments and Cashfree payouts                           |

A screen is built **once** and works on both phones. Its owner builds it, and
the other person checks it on their platform before it's marked done.

**Read before any task:**

- [AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md)
- [DESIGN.md](DESIGN.md), for the approved design and decisions
- [DESIGN-AUDIT.md](DESIGN-AUDIT.md), for the native specs (Liquid Glass, text
  styles, icons) and the store checklist
- The design canvas (private): https://claude.ai/artifact/LUkeMkarkxY8n6a3XAYDLk

**Legend:** `[ ]` not started · `[~]` part-done (name what's missing) · `[x]` done · `[!]` blocked

**Every task is done only when:**

- `pnpm --filter @buybuild/app typecheck`, `lint` and `test` pass, and `pnpm lint` passes at the root.
- It works on an iPhone (the app is light only since 25 December 2026), and the teammate has checked it on Android.
- VoiceOver reads it, and nothing clips at the largest text size.

## Design is the source of truth

The approved UI/UX is the design canvas plus [DESIGN.md](DESIGN.md). The app must
match it: layout, tokens, copy, states and section tabs.

- **Build from the canvas.** Take every value from DESIGN.md tokens and
  `theme.ts`, never from guesses. Raw hex and one-off sizes in screens are not
  allowed.
- **Design changes go to the design first.** Update the canvas and log the
  change in DESIGN.md, then change the app in the same PR, or the next one,
  linked to it. Code that differs from the design without a DESIGN.md entry is
  a bug.
- **Code-led changes** (something turns out unbuildable or wrong in practice):
  fix the code, then update the canvas and DESIGN.md the same day, so the two
  never drift.
- **Every screen PR** includes a screenshot of the build next to the canvas
  board.

## Skills — which one to use when

Claude Code loads these by name (`/skill-name`) or on its own when the task
matches. The app is **Expo / React Native**, so the native-Swift skills only
apply to the few native pieces: SwiftUI controls through Expo UI (3.0) and the
Live Activity widget (3.3).

**Where they live.** Apple's skills are in `~/.claude/skills`, exported from
Xcode 27.2 with `xcrun agent skills export --output-dir ~/.claude/skills`. After
an Xcode update, run it again with `--replace-existing`. Community skills are in
the repo, in `.claude/skills` and `skills-lock.json`; the teammate gets them with
`npx skills experimental_install`.

| Task                                                                    | Skill                                    | Notes                                                                                                                                                               |
| ----------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any screen or shared component (0.2–0.5, all of section 1)              | `expo-native-ui`                         | The main UI skill: native tabs, stack headers, modals, Expo UI. Use it before `swiftui-*`.                                                                          |
| SwiftUI controls through `@expo/ui` (3.0), Live Activity in Swift (3.3) | `swiftui-specialist`, then `swiftui-pro` | Apple's rules first, then Paul Hudson's list of common agent mistakes as a review. Not for React Native screens.                                                    |
| New SwiftUI 27 APIs, Liquid Glass (3.1)                                 | `swiftui-whats-new-27`                   | Check which APIs need iOS 27 before using them.                                                                                                                     |
| iPad (3.4), and iPhone Duo / split screen / Stage Manager               | `app-resizability`                       | In Expo, check `supportsTablet` and `requireFullScreen` in `app.json`. Then test folded, unfolded and rotated in the simulator.                                     |
| Checking a task before marking it done                                  | `device-interaction`                     | Launches the app in the simulator, takes screenshots and taps through the flow. Use it for the light/dark and largest-text checks in "done when".                   |
| Slow screen, high memory, dropped frames                                | `xctrace`                                | Profile with Instruments from the command line.                                                                                                                     |
| App icon (4.3)                                                          | `app-icon`                               | Start from the logo files already in the repo. Covers the Expo icon config and Icon Composer (Liquid Glass). We don't need its SnapAI image generator.              |
| Before every TestFlight / App Review submission (4.5)                   | `app-store-preflight-skills`             | Scans an Xcode project, so run `npx expo prebuild -p ios` first (don't commit `ios/`). The deeper metadata check needs the `asc` CLI, a **new tool, so ask first**. |
| Translating the app into Indian languages (not planned yet)             | `ios-localization`                       | Use only its date, number and plural formatting rules and the `app.json` permission strings. String Catalogs don't apply to React Native text.                      |
| After launch: store listing health                                      | `aso-audit`                              | Needs the live App Store ID, so only after the app is published.                                                                                                    |
| After launch: paid search ads                                           | `apple-search-ads`                       | Only if we run Apple Search Ads. Never spend without approval.                                                                                                      |
| Siri / Shortcuts (not planned)                                          | `app-intents-specialist`                 | Siri App Integration and Siri Evaluations need the Xcode 27.3 beta and aren't installed.                                                                            |

**Not for this app:** `building-document-based-swiftui-applications`,
`adopt-c-bounds-safety`, `modernize-tests` (our tests are Vitest) and
`audit-xcode-security-settings` (the `ios/` folder is regenerated by prebuild,
so build settings changed there are lost). macOS Touch Gestures isn't needed:
there is no Mac app. The `android/skills` pack (Compose, edge-to-edge, Play
billing and others) is installed for the teammate; see [ANDROID.md](ANDROID.md).

## Motion and UX principles

Every screen that moves follows these 20 rules. They come from the `ux-motion`
skill; load it with `/ux-motion` when building or reviewing anything animated.
A screen usually needs four or five of them, not all twenty.

**Tools.** Use React Native's built-in `Animated` API with `useNativeDriver`,
and native transitions from Expo Router and SwiftUI (Expo UI) wherever the
system already animates. `react-native-reanimated` and `expo-haptics` aren't
installed: they are **new dependencies, so ask first**.

**Always on:** when Reduce Motion is on (`AccessibilityInfo.isReduceMotionEnabled`),
replace movement with a quick fade or no animation. Never animate text, prices
or data.

| #   | Principle            | Rule                                                                                                                                                    | In this app                                                                      |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | Squash and stretch   | On a press or bounce, squash one axis and stretch the other (scaleX 1.1, scaleY 0.9), 80–150 ms.                                                        | Save button, toggles. Never on text or numbers.                                  |
| 2   | Anticipation         | A small move the other way before a big one: 60–200 ms, 5–25% of the main move.                                                                         | Only for big moves, such as swiping a listing away. Plain buttons don't need it. |
| 3   | Stagger              | Bring list items in 30–60 ms apart, whole cascade under 300 ms; show items after the 6th–8th together.                                                  | First load of Discover and search results only, not on every scroll.             |
| 4   | Follow through       | Child parts lag the parent by 20–60 ms, or use a spring with a small overshoot (damping ratio 0.7–0.85).                                                | Sheets (filters, photo options) settling.                                        |
| 5   | Slow in, slow out    | Ease-out to enter, ease-in to leave, ease-in-out to move across the screen. Linear only for spinners.                                                   | All custom animations.                                                           |
| 6   | Moving in arcs       | Diagonal moves curve: different easing on x and y. Moves under 40 pt can stay straight.                                                                 | An item flying into the Cart or Saved tab.                                       |
| 7   | Secondary action     | A smaller motion backs up the main one, at the same time or just after, and never competes with it.                                                     | The heart fills as the saved count changes.                                      |
| 8   | Snappy timing        | Press feedback 100–150 ms; most transitions 150–300 ms; big panels up to 400 ms; over 500 ms feels slow.                                                | Default to the system's own transition timing.                                   |
| 9   | Exaggerated feedback | Push important moments past real: pop to 1.2×, a wrong OTP shakes 3 times in 300 ms. Rarely.                                                            | Wrong OTP on sign-in; saving a listing.                                          |
| 10  | Solid drawing in 3D  | Depth through layered shadows, top highlights and small tilts (up to 10–15°).                                                                           | Keep it light: no glass on cards (see 3.1).                                      |
| 11  | Origin awareness     | Things grow from what was tapped.                                                                                                                       | Menus from their ⋯ button; the photo viewer from the tapped photo.               |
| 12  | Fitts's law          | Touch targets at least 44×44 pt on iOS and 48×48 dp on Android (shared screens use 48), even when the icon is smaller; frequent actions near the thumb. | Already a rule for every component (0.2). Main actions in the bottom half.       |
| 13  | Rubber banding       | Dragging past an edge stretches with resistance, then springs back.                                                                                     | Native `ScrollView` and sheets already do this; keep it for any custom drag.     |
| 14  | Hick's law           | Fewer choices: group the rest, hide advanced options, mark the recommended one.                                                                         | Search filters: the common ones first, the rest behind "More filters".           |
| 15  | Von Restorff         | Only one thing per view stands out.                                                                                                                     | One orange (#FF5A00) primary button per screen.                                  |
| 16  | Doherty threshold    | Visible feedback within 100 ms, a full response within 400 ms; otherwise optimistic update, skeleton or progress.                                       | Save and Undo update at once; lists show a loading skeleton.                     |
| 17  | Interruptible motion | Animate from the current value, never block input while something moves.                                                                                | Sheets, menus and toggles can be reversed mid-way.                               |
| 18  | Fast closing         | Close in a half to a third of the opening time: open 250 ms ease-out, close 100–150 ms ease-in.                                                         | Sheets, menus, the photo viewer.                                                 |
| 19  | Peak-end rule        | Give the end of a flow a real moment, and fix the most frustrating step first.                                                                          | Listing posted, order placed, contact revealed: a clear success state.           |
| 20  | Frequency of use     | The more something is used, the less it animates.                                                                                                       | Tab switches and search: instant. Celebrate only rare moments.                   |

**Before a screen is done:** every animation has a reason (feedback,
orientation or emphasis); closing is faster than opening; anything that moves
can be interrupted; every tap shows a response within 100 ms; and it still works
with Reduce Motion on.

## Apple rules that apply to this app

Checked against Apple's official pages on 2026-11-19. Before each submission,
re-check the [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
and the [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/),
because Apple changes them.

| Rule                                | What it means here                                                                                                                                | Where                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **5.1.1(v) Account deletion**       | Anyone who can create an account must be able to delete it inside the app.                                                                        | Task 2.1, blocker          |
| **5.1.1(v) Browsing without login** | Browsing never asks for sign-in; only contacting, checkout and saving do.                                                                         | Sign-in (21)               |
| **5.1.1(i) Privacy policy**         | A link in App Store Connect and inside the app.                                                                                                   | Account › Legal, sign-in   |
| **5.1.2 Tracking (ATT)**            | Ask permission only if a tracking or ads SDK is added; privacy labels must match.                                                                 | Task 4.2                   |
| **3.1.1 In-app purchase**           | Premium (more reveals) is a digital unlock, so on iOS it must use Apple IAP. Never sell it through Cashfree on iOS, and don't link out to buy it. | Task 3.2, blocker          |
| **3.1.3(e) Physical goods**         | Building materials are physical, so Cashfree is allowed for them.                                                                                 | Checkout (16)              |
| **1.2 User-generated content**      | Listings, ratings and businesses need a way to filter content, to report it (with timely responses), to block users, and published contact info.  | Task 2.2, Help and support |
| **2.1 Completeness**                | No dead buttons, placeholder text or test data. "Ask a question" stays off until its API exists; the notifications inbox needs its API.           | All screens                |
| **2.3 / 2.3.2 Metadata**            | Screenshots show real behaviour and mark Premium as paid. No real brand names or unlicensed photos.                                               | Task 4.3                   |
| **4.1 Copycats**                    | Original design only (see DESIGN-AUDIT.md, originality).                                                                                          | —                          |
| **4.8 Login services**              | Not required: the app uses its own phone login. If Google or another social login is ever added, Sign in with Apple must be offered too.          | —                          |
| **HIG**                             | 44×44 pt touch targets, Dynamic Type, VoiceOver, and Liquid Glass only on navigation and controls.                                                | DESIGN-AUDIT.md            |

**Before each submission:**

- [ ] Delete-account flow works end to end on a real build.
- [ ] Premium buys through IAP only; restore works.
- [ ] No placeholder content, test accounts are documented in App Review notes, and the demo login works.
- [ ] Privacy labels match every SDK in the build.
- [ ] Notification and photo permissions are asked in context, with clear purpose strings in `app.json`.
- [ ] Screenshots: no real brands, licensed photos only.

---

## 0. Foundations — do first, the teammate waits on these

- [~] **0.1 Theme.** Built 2026-11-19; light and dark contrast checked by `theme.test.ts`. Left: the Android check (ANDROID.md 0.3), and VoiceOver and largest text on a device. Dark mode stays off until screens move to `useColors()` (DESIGN.md log). Bring `src/lib/theme.ts` into line with the DESIGN.md tokens:
  - orange fill #FF5A00 with #001722 text, replacing #BD4000 with white
  - white ground, the dark palette and the Android outlines #83949C / #61798A
  - Manrope and Inter mapped to text styles that scale with the phone's text-size setting (the table in DESIGN-AUDIT.md)
- [~] **0.2 Shared components** Built 2026-11-19 in `src/features/ui` (`ScreenState` covers empty, error and offline; `LoadingSkeleton` is loading). Left: the Android check (ANDROID.md 0.3), and VoiceOver and largest text on a device. The list: Button (primary/secondary), Chip, Card (full, row, small), Sheet, Stepper, StatusPill, and the empty, loading, error and offline states (screen 22).
  - Every one has a 44 pt / 48 dp minimum touch target and minimum heights, not fixed ones.
  - Every one has a screen-reader label.
- [~] **0.3 Section tab bars.** Built 2026-11-19 with native tabs, one navigator per section; switching proved on the iOS 26.5 simulator, so no JS fallback. Left: the Android check (ANDROID.md 0.3), and VoiceOver and largest text on a device. Three tab sets that change with the section:
  - Properties: Home · Search · Sell · Saved · Account
  - Materials: Home · Categories · Cart · Orders · Account
  - Services: Home · Search · Interests · Account
  - Shown for launch (2026-12-16): Materials and Services have Home and Account only. Categories, Services Search and Interests are hidden until built; Cart and Orders until materials ordering is on.
  - Use Expo Router native tabs (`expo-router/unstable-native-tabs`, SDK 54–57) so iOS draws real Liquid Glass. First prove it can switch between tab sets; if it can't, fall back to the JS tab bar and record that in DESIGN.md.
- [~] **0.4 Section switch.** Built 2026-11-19 (`SectionSwitch`, `goToSection`). React Native until Expo UI (3.0). Left: the Android check (ANDROID.md 0.3), and VoiceOver and largest text on a device. The tiles on the Properties Home, plus the Properties | Materials | Services switch on the Materials and Services homes.
- [~] **0.5 Navigation shell.** Built 2026-11-19. Not yet checked signed in, with no API running: large titles, checkout to order, posted to Sell. The photo viewer modal comes with the gallery (1.4). Left: the Android check (ANDROID.md 0.3), and VoiceOver and largest text on a device. Native stack headers, with large titles on Sell and Account. Checkout, sign-in and the photo viewer open as full-screen modals.
- [x] **0.6 Hand-off.** Tell the teammate the foundations are merged; they start their section from here. Done 2026-11-20: foundations merged in PR #101 and the teammate told.

## 1. Properties screens (yours)

All on endpoints that exist today. Search filters live in the route params.
Every list has four states: loading, empty, error and filled.

**Signed in is now possible (1.9, 2026-12-05).** Every "try it signed in against a running API" below can be done: start the API, sign in from Account (in development, "Developer sign-in (no SMS)" skips the text when the API allows it).

- [~] **1.1 Home** (screen 1) — hero search, Buy/Rent chips, section tiles, "New in Dharwad". Built 2026-11-20 (DESIGN.md log). Left: check the filled carousel and the city picker against a running API, the Android check, and VoiceOver on a device.
- [~] **1.2 Discover** (2) and **Search and filters** (3): `/v1/listings/search` and places; filters in a sheet. Built 2026-11-20 (DESIGN.md log). Left: check results, counts and localities against a running API, the Android check, and VoiceOver and largest text on a device.
- [~] **1.3 Listing cards** (4): full, row and small variants, with save. Built 2026-11-20 (DESIGN.md log). Left: see them with real data, the Android check, and VoiceOver on a device.
- [~] **1.4 Property details** (5) and **Gallery** (6): `/listings/public/{code}` and `/similar`. "Ask a question" stays behind the `askEnabled` flag, **off at launch**. Built 2026-11-20 (DESIGN.md log). Left: see it with real data, the Android check, and VoiceOver and largest text on a device.
- [~] **1.5 Contact owner** (7): `/v1/contact-reveals`. Built 2026-11-20 (DESIGN.md log). Left: try it signed in against a running API, Copy (needs `expo-clipboard`, ask first), See Premium with IAP (3.2), the Android check and VoiceOver.
  - The number is never in the app until the server returns it.
  - `ContactPanel` keeps its locked variant with no `phone` field.
- [~] **1.6 Post wizard** (8): `POST /v1/listings`, photo upload, the system photo picker via `expo-image-picker`. Tap a photo for its options; no long-press. Built 2026-11-20 (DESIGN.md log). Left: post one signed in against a running API (photos too), the map pin and optional extras, the Android check and VoiceOver.
- [~] **1.7 Sell dashboard** (9), **My listings** (10) and **Leads** (11): received reveals, counts, lead status, pause, availability and delete. Built 2026-11-20 (DESIGN.md log). Left: try them signed in against a running API, Edit in the ⋯ menu (needs an edit form), the Android check and VoiceOver.
- [~] **1.8 Saved** (12): `/listings/shortlist` and `/saved-searches`, with Undo. Built 2026-11-21 (DESIGN.md log). Left: try it signed in against a running API, the Android check (snackbar rules unverified) and VoiceOver.
- [~] **1.9 Account** (13) and **Sign-in** (21): `/auth/me`, OTP. The token is kept only in `expo-secure-store`. Close keeps the person browsing. Built 2026-12-05 (DESIGN.md log). Seen on the iOS 26.5 simulator with no API: signed-out Account (Sign in, Legal), the sign-in modal, the offline message and Close back to Account. Left: the signed-in Account (profile, rows, Sign out, Delete) and a real SMS code against a running API, OTP autofill on a device, VoiceOver and largest text on a device, and the Android check. Actions that need an account return you to the screen that asked, not to the action itself: tap it again.

## 2. Backend — yours

Each change starts in `packages/contracts/openapi.yaml`, then
`pnpm gen:contracts`. Never write an API type by hand.

- [x] **2.1 Account deletion — App Store blocker.** Done 2026-12-04.
  - The endpoint: `GET /v1/auth/me/deletion` (what blocks it) and `POST /v1/auth/me/delete`, confirmed by a fresh OTP for the account's own number. One transaction: personal details erased, listings, projects and businesses archived, orders and ledgers kept with the person anonymised, every session revoked. Refused while an order is on its way or money is owed to them.
  - The screen: Account › Delete account (red, under Sign out) opens a sheet that explains, then confirms with a texted code. The website has the same flow on Account › Profile, and a public page at `/delete-account` for Google Play's web link.
  - No database migration. Left for you: enter `https://<site>/delete-account` in App Store Connect review notes if asked and in Play Console's Data safety form.
- [x] **2.2 Blocking users.** Done 2026-12-04 (DESIGN.md log); try it signed in against a running API. Block and unblock endpoints. "Block this buyer" on Leads, and "Report or block" on listings and businesses.
- [~] **2.3 Notifications inbox.** Built 2026-12-06 (DESIGN.md log).
  - The endpoints: `GET /v1/notifications` (paged, newest first, with the unread count), `POST /v1/notifications/{id}/read` and `POST /v1/notifications/read-all`. They read the existing notifications table, which is also the push outbox. No database migration.
  - The screen: a bell with an unread badge on Home opens screen 20. Tapping a row marks it read and opens its screen in the app, or the website for support, seller and agent pages.
  - Left: the push-permission card moves to 2.4, plus the Android check, and VoiceOver and largest text on a device.
- [ ] **2.4 Push.** A device-token table and endpoint, with sending through the existing notification outbox.
  - Needs `expo-notifications`, a **new dependency, so ask first**.
  - Ask permission in context (screen 20), never at launch.

## 3. iOS-only

**How the iPhone UI is built.** Screens are React Native, shared with Android.
On iPhone, the controls Apple draws best are real **SwiftUI**, through
[Expo UI](https://docs.expo.dev/versions/latest/sdk/ui/) (`@expo/ui`). Expo
describes it as components that "build UIs directly with Jetpack Compose and
SwiftUI from React", placed inside a `Host` view.

- [~] **3.0 SwiftUI controls with Expo UI.** Started 2026-11-21: `@expo/ui` ~57.0.26 added (in Expo Go on SDK 57); segmented controls and the My listings ⋯ menu are SwiftUI on iPhone (DESIGN.md log). Left: toggles, the sort and delivery-slot pickers, glass buttons over photos, the stepper, and the ⋯ menu seen signed in.
  - **Check first:** confirm `@expo/ui` is supported on our Expo SDK (57) and how stable it is, on Expo's docs. It's a **new dependency, so ask before adding it**.
  - **Use SwiftUI for:**
    - segmented controls (Discover, Post wizard, My listings, the section switch)
    - toggles (filters, house rules)
    - pickers and menus (sort, the ⋯ actions, delivery slot)
    - glass buttons over photos
    - the stepper (quantity)
  - **Keep React Native for:** lists, cards, layout and anything with our own styling.
  - **Platform split:** each control lives in a small `*.ios.tsx` file next to its shared component. Android keeps the React Native or Material version, so your teammate's work is unaffected.
  - **Rules still apply:** the SwiftUI controls follow the DESIGN.md tokens (orange #FF5A00 tint, text styles), 44 pt targets, VoiceOver labels and Dynamic Type.
  - **Fallback:** if a control can't match the design or isn't stable, keep the React Native one and record why in DESIGN.md.

- [ ] **3.1 Liquid Glass.** Follow the spec table in DESIGN-AUDIT.md:
  - system tab bar and navigation bars (the tab bar is done another way: our own bar on glass, DESIGN.md log 2026-12-25)
  - glass buttons (`UIButton.Configuration.glass()` / `.glassEffect()`) only over photos
  - no glass on cards or content
- [ ] **3.2 Apple in-app purchase for Premium — App Store blocker.** Server side is built dark (2026-12-19, docs/payments/APPLE_IAP.md): `POST /membership/apple/verify` + notifications; the app must set the account token to the user id. App side built dark the same day (DESIGN.md log): StoreKit 2 via expo-iap, Restore, plain Premium screen. Left: store products, a development build, a sandbox purchase on a device.
  - StoreKit 2 products, plus a server check of each App Store transaction.
  - Restore purchases.
  - Premium must never be sold through Cashfree on iOS.
  - Needs an in-app purchase library, a **new dependency, so ask first**.
- [ ] **3.3 Delivery Live Activity.** An ActivityKit widget extension in Swift.
  - State is only `{status, slot, sellerName}`; no address and no delivery code.
  - Updated by push and ended at delivery.
  - Needs 2.4.
- [ ] **3.4 iPad.** The search split view from the tablet design.

## 4. App Store release

- [ ] **4.1 Apple Developer account,** bundle ID, signing through EAS.
- [ ] **4.2 Privacy.** Privacy labels and the privacy policy link. Add the tracking (ATT) prompt only if a tracking SDK is added.
- [ ] **4.3 Screenshots and metadata.**
  - No real brand names (UltraTech and others) and only licensed photos.
  - Mark Premium as paid.
- [ ] **4.4 Device testing.** VoiceOver, largest text size and Reduce Motion on a real iPhone, using the test plan in DESIGN-AUDIT.md.
- [ ] **4.5 TestFlight,** then App Review. Approval is never guaranteed.

## Working together

- **Branches:** `ios/<task>` off the shared mobile branch, one task per PR.
- **Don't edit the teammate's section files.** Ask instead. Shared files (`src/lib/*`, `src/features/ui/*`, theme) change through a PR the other person reviews.
- **Log every design decision in DESIGN.md the same day.**
- Shared screens must pass **both** rule lists: Apple in [IOS.md](IOS.md) and Google in [ANDROID.md](ANDROID.md).
