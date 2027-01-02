# DESIGN — Mobile App

The app's design system and every design decision. The approved design is page 4
(see the log, 2026-12-26), which replaces page 2.

**How this file is kept.** Every approved screen and every design decision gets a
dated line in the [Decision log](#decision-log) the same day, newest first,
including what was rejected and why. A decision that reverses an earlier one says
so and leaves the earlier entry in place. If the design and this file disagree,
this file wins and the drawing gets fixed.

**Where the drawings are.** The page 4 boards, `P4<Name>`, drawn 412 wide.
Take sizes, colours, words and icon paths from them, except where
[Where the drawing is not followed](#where-the-drawing-is-not-followed) says
otherwise. Names, prices and counts on a board are examples.
Most boards are drawn in orange; in the app each section wears its own colour, as
the `P4Theme` boards draw it.

**Nothing is removed because it is not drawn.** Every feature, field, message,
retry, undo, "Load more", video, RERA number, floor plan, resend code, clear
pincode, renew and map link keeps working, styled like its nearest drawn
neighbour.

## Principles

- **Light first, dark by choice.** Light is a tinted ground with flat white cards on it.
  Dark is a navy ground with lighter navy cards. The app opens in Light until the person
  picks Dark or System in Account, whatever the phone is set to. The phone's own alerts
  and pickers follow the choice, and so does an iPhone's keyboard. An Android keyboard keeps
  its own theme.
- **One colour per section.** Properties is blue, Materials orange, Services green:
  the top bar, the main button, the chosen tab and the ground. Screens outside the
  three are white with an orange button.
- **Chosen is the section's tint** with a dark outline in its colour, and a tick in a form.
- **Each section has its own drawing:** arched windows and a street for Properties,
  bricks for Materials, tools on a rope and round faces for Services. Nowhere else.
- **Photos keep their words underneath** or on a solid white plate. No dark washes
  or fades over a photo.
- **Show only what the API gives.**
- **Accessibility floor:** role, label and state on every control; headings
  marked; errors announced; focus moves sensibly after a reveal; nothing works
  only by hover, colour or a gesture.

## Tokens

`src/lib/theme.ts` holds these. Screens use the names, never a hex value, an rgba,
a `fontSize` or a `fontFamily` of their own. If this file and `theme.ts`
disagree, this file wins and the code is the bug.

The same on every screen:

| Token | Value | Use |
| --- | --- | --- |
| `page` | `#FFFFFF` | Cards, sheets, the tab bar, fields, a chip that is off |
| `raised` | grey | A loading block, a disabled button |
| `line` / `controlLine` | `#E4E4E0` / `#868680` | Dividers, decoration only / the outline of anything typed in or chosen |
| `ink` / `onInk` | `#171717` / `#FFFFFF` | Words, icons, the `dark` button / words on it |
| `muted` | `#5F5F5A` | Secondary lines, captions, hints |
| `danger` / `dangerPale` | `#A61B1B` / `#FCE9E9` | Destructive and error words, an error's outline and ground |
| `good` / `goodPale` | `#0B6B43` / `#DDF1E6` | Done, live, and "Verified by Buy N Build" |
| `overPhoto`, `sheetScrim` | `#FFFFFF`, `rgba(23, 23, 23, 0.55)` | Buttons on a photo, behind a sheet |

The section's own, which `useColors()` picks by itself:

| Token | Neutral | Properties | Materials | Services | Use |
| --- | --- | --- | --- | --- | --- |
| `action` / `onAction` | `#FF5A00` / `#171717` | `#0F5F94` / white | `#FF5A00` / `#171717` | `#0B6B4F` / white | The main button |
| `header` / `onHeader` | white / `#171717` | `#0F5F94` / white | `#FF5A00` / `#171717` | `#0B6B4F` / white | The top bar |
| `headerTab` | `#EDEDE9` | `#3175A3` | `#E35203` | `#2D8068` | A picture tab that is not chosen |
| `surface` | `#F4F4F2` | `#EFF5FA` | `#F6F3F0` | `#F0F6F2` | The ground |
| `tint` | `#FFE3D3` | `#D2E7F5` | `#FFE3D3` | `#D3EEDF` | A chosen chip, a soft button, behind an icon |
| `tintStrong` | `#FFC4A1` | `#9FC9E6` | `#FFC4A1` | `#A3D6BC` | The strongest ground that still carries `ink` |
| `accent` | `#C24400` | `#0F5F94` | `#C24400` | `#0B6B4F` | Icons and outlines. Never under `ink` words |

`board`, `onBoard`, `onBoardMuted` and `boardLine` are the large dark card, like "Today at
the yard". `plate` is behind a product's photo and stays light in both themes, because the
photo has a white ground of its own.

Dark, the same names. The ground is `#0B1B26` in every section:

| Token | Dark value |
| --- | --- |
| `page` / `raised` | `#152B39` / `#223D4C` |
| `line` / `controlLine` | `#274250` / `#7C96A4` |
| `ink` / `onInk` / `muted` | `#EAF1F5` / `#0B1B26` / `#A7B8C2` |
| `board` | `#2C4C60` |
| `danger` / `dangerPale` | `#FF9D94` / `#4A262A` |
| `good` / `goodPale` / `waitPale` | `#6FD3A0` / `#173F30` / `#54420F` |

| Token | Neutral | Properties | Materials | Services |
| --- | --- | --- | --- | --- |
| `action` | `#FF5A00` | `#2676AC` | `#FF5A00` | `#1F7A5B` |
| `header` | `#152B39` | `#0E4A73` | `#8F3606` | `#0B4F3B` |
| `tint` | `#4B2B1A` | `#1D4358` | `#4B2B1A` | `#173F30` |
| `accent` | `#FF8F52` | `#7CC3E3` | `#FF8F52` | `#6FD3A0` |

`theme.test.ts` checks the contrast of every pair in both themes. The full-screen photo
viewer and the opening logo look the same in both.

The section comes from the route: `themeOfRoute()` in `lib/sectionTheme.ts`, set once
for each root screen. A part that must wear another section's colours, like a door
to Materials on Home, passes it: `useColors('materials')`.

### Contrast rules

WCAG 2.2 AA is the floor. `src/lib/theme.test.ts` checks the pairs.

- `ink` and `muted` read on white, every `surface` and every `tint`.
- Words on `action` and `header` are always `onAction` and `onHeader`. White on orange
  is 3.1 and never used.
- `ink` on `accent` fails: use `tintStrong` when a tile must be stronger.
- `controlLine` is 3:1 on white and on every ground. `line` never marks a control alone.
- `headerTab` on Properties and Services is darker than drawn, so its white words pass.

### Type

**Onest** 400, 500, 600 and 700 for everything. A face carries its weight in its name,
so no style sets `fontWeight`. Sizes: 28, 24, 21, 19, 18, 17, 16, 15, 14 and 12, each a
name in `textStyles`; a screen uses the name.

Onest has no rupee sign, so the phone draws ₹ in its own font beside the figures.

- All text grows with the phone's text size. No `allowFontScaling={false}` and no
  fixed height around words: use `minHeight`, and let rows wrap.
- Only `display`, `bigNumber` and one-line labels in a fixed space (badges,
  segments, tabs) set a maximum growth, and a search field's hint while the
  field is empty (1.4; typed words grow freely). `display` stops at `displayMaxScale`, 1.45,
  and `bigNumber` at `bigNumberMaxScale`, 1.15. A page's title in its header,
  `headline` included, stops at 1.45 too.
- Narrower phones get slightly smaller text and side margins
  (`lib/designWidth.ts`): about 6% at 393, never past 10%, never under 12. Build
  for 320 to 430 wide. A price is never clipped.
- A large typed number is set smaller when it is too long for its box, never
  below 20.

### Shape and space

| `radius` | Value | For |
| --- | --- | --- |
| `card` | 18 | Card, panel, large photo |
| `sheet` | 28 | The top corners of a sheet, the foot of a coloured top |
| `bar` | 24 | Floating tab bar |
| `tile` | 18 | A picture tab, a tile |
| `control` | 14 | Field, choice row, thumbnail |
| `checkbox` | 7 | Tick box |
| `pill` | 999 | Button, chip, badge, search field, round button |

- Side margin `pageEdge` (16). Cards are 12 apart with 14 inside; a new section starts
  20 below the last.
- Touch targets are 48 or more on both phones (`minTouch`).

### Borders and shadows

An ordinary card is flat white on the tinted ground, with no border, and no card stands
inside another. Only what floats has a shadow (`shadows`): a card over a photo, the
search field on a home, the tab bar, the bottom action bar.

No blur and no glass of our own. One exception: the floating tab bar is Apple's
Liquid Glass on iOS 26 and later (see Navigation). Never glass on cards or content.

## The arch

`ArchPhoto`: a home seen through an arched window. On Properties only: the first home,
the doors under "Pick your door", and every home in a list. `SectionStrip` is the
drawing under each home's search field. Page 2's house shapes are gone.

## Shared parts

Use these before writing your own. In `src/features/ui/` unless a folder is
given; each file says what its props do.

| Part | What it is |
| --- | --- |
| `Button` | A pill. `primary` the section's colour; `secondary` white with an outline; `soft` the tint; `dark` ink; `destructive` solid red with white words. Busy keeps its words and adds a spinner. `size="small"` hugs its words. |
| `RoundIconButton`, `HeaderButton` | A white circle over a photo; an icon on the top bar. Both have a spoken label. |
| `TextLink` | Underlined words, no arrow. `isOnHeader` on the coloured bar. |
| `TextField`, `NumberField`, `SearchPill` | White with a `controlLine` outline and a real label. An error has a `danger` outline and its message under it. |
| `Chip`, `ChoiceRow`, `RadioRow`, `CheckboxRow` | Outlined; chosen is the tint with the section's outline. A form answer, and a filter in a page's header (`isOnHeader`), has a tick too. |
| `Segmented`, `ToggleRow`, `Stepper` | Two or three choices in one track; a switch; a number with minus and plus. |
| `SectionTitle` | Title with an optional link or grey note at the right. |
| `ScreenHeader` | Back, the title and one thing at the end, on the section's colour. `children` sit on the colour (search, pills) and round its foot; `below` is a white strip for `StepProgress`. |
| `OverlapCard` | The flat white card. |
| `FactRows`, `DisclosureRow` | Lines inside a white card. `FactRows` has no box of its own. |
| `PhotoTop` | The photo that opens a page. The first card laps `PHOTO_LAP` over its foot. |
| `ArchPhoto`, `estate/ListingRowCard` | The arched photo; a home in any list. |
| `Photo`, `PhotoMosaic`, `PhotoLabel`, `PeakedPhotoTab` | Photo and placeholder; the "Inside" grid; labels on a photo. |
| `CutOut`, `pictures.ts`, `PlainBag` | Bundled pictures by name; the unbranded cement bag, drawn in SVG. |
| `ScreenState`, `HousePanel` | Empty, error and done: a round tinted icon, a title, one sentence, one button. |
| `CountTiles`, `BudgetBars` | Numbers in tiles; budget choices as boxes. |
| `Badge`, `StatusPill` | Status in words. Never colour alone. Amber (`wait`) is for something on hold. |
| `StepProgress` | Bars, and "Step 2 of 7" in words. |
| `Sheet`, `ConfirmSheet`, `AskDialog` | See [Sheets](#sheets). Wrap what opens below the fold in `ShowInSheet`. |
| `UndoBar` | A message with Undo. Announced; stays until used or replaced, never on a timer. |
| `StickyAction` | The bottom bar: price and a note, an optional second action, the one main button. The two stack with large text. |
| `PhotoSourceSheet`, `ActionMenu` | Camera or phone; the ⋯ menu (the system's on iPhone, a sheet on Android). |
| `useFieldInView` | iPhone: keeps the field being typed in above the keyboard. |
| `Icon` | Every icon by a plain name. No emoji. |
| `LoadingSkeleton`, `estate/ListingCardSkeleton` | Still blocks shaped like what will arrive. No shimmer. |
| `navigation/SectionHeader`, `SectionSwitch`, `SectionStrip` | A home's coloured top, its three picture tabs, and the drawing under the search field. |
| `navigation/SectionTabs`, `navigation/tabBarSpace.ts` | The floating bar; `useTabBarSpace()` is the bottom padding every tab screen's scroll needs. |

## Navigation

### The three sections

Properties, Materials and Services, changed with the picture tabs at the top of a
section's home. Properties is the root: the others open over it, so Back returns
there, and moving between Materials and Services replaces.

### The floating tab bar

One white rounded bar, the same on iPhone and Android. The selected item has a pill in
the section's colour behind its icon, and a bold label. Labels always show.

**On iOS 26 and later the bar is Liquid Glass** (`expo-glass-effect`), tinted with
14% `page`. Every label is `ink`, because `muted` is too faint over a photo. Older
iPhones and Android keep the white bar. With Reduce Transparency on, iOS itself turns the
glass solid white; no code of ours does it. Each person's own Liquid Glass setting
(Settings, Appearance) also changes how clear it looks: check at 0%, 50% and 100%.

**A finger can slide along the bar** (`useBarSlide`): the pill follows it, and the
place it is over opens when it lets go. On glass the pill becomes a drop of clear
glass that stands taller than the bar, grows the icon and name it is over by 14%, and
pulls longer and thinner the faster it goes. It is drawn under the labels so they stay
sharp. Past either end it stays on the end place. Sliding
back to the open tab changes nothing. A tapped tab slides the pill over in 260 ms, with
the same drop. With Reduce Motion on, the pill jumps instead and the drop stays flat.

| Section | In the bar, in order |
| --- | --- |
| Properties | Home, Search, Sell, Saved, You |
| Materials | Shop, Groups, Search, List, You |
| Services | Services, Search, Interests, You |

- Basket and Orders take Search's place once materials ordering is on; they are hidden
  while it is off. **List** ("Your list", with the number of items on it) is there only
  while it is off, empty or not.
- **Sell** is the seller hub (post, my listings, leads): a place, not an action.
- The bar is ours, so it carries what a system bar would: tab roles, the selected
  state, the safe area, and it must never cover content or a focused field.

### Pages

- **Pages of one thing have no tab bar:** a home and its photos, a product, a
  shop, a business, a photo, and Premium. Some boards draw the bar there; we do
  not. They are routes in the root stack, over the tabs, so Back returns to the
  tab they were opened from. A link opened cold has Properties underneath. From
  one of these, reach a tab with `router.dismissTo`: `push` and `navigate` would
  put a second set of tabs on top. Between tabs of one section it is `navigate`, and
  from Properties to another section `push`. `tabMethod` decides.
- Lists, Discover, notifications and the seller's own lists stay in their tab. The
  bell stays in your section (`/inbox` from Materials and Services).
- Full-screen modals (sign in, the post forms) cover the bar and have Close top
  left. Signing in returns to the page that asked.
- Requirements are one stack over the tabs (`/requirements`), behind sign-in.
- **Also in the root stack, with no tab bar:** a project, a builder, an expert, a
  business's past work, compare, the two loan calculators, Ask our team, the pages
  that look after your business (`/sell/review`, `interest`, `work`, `add-job`,
  `verification`), Change your number, About us, Become an agent and Help and support.
- **In a tab, with the bar:** the lists of projects, builders, experts and trades,
  Recently viewed, and the enquiries you sent or received.
- Filter and search state lives in the URL, so results can be shared.

## Sheets

- The tinted ground, 28 top corners, a handle, over `sheetScrim`. The same on both phones,
  and only as tall as its content.
- Title on the left (`titleSmall`), then Clear all or Reset where there is one,
  then a white round cross read out as "Close".
- Back, a tap on the scrim and the cross all close it. The main button stays above
  the keyboard.
- **Confirm sheets** (`ConfirmSheet`): a white card in the middle of the screen. A
  question as the title, what happens in one or two sentences, then the action above
  Cancel. A destructive action is solid red. A failure shows inside the card, and it
  cannot be closed while it is working.
- **Reveal number always opens a confirm sheet first**, saying that the person's
  name and number are shared and how many free reveals are left.

## Motion

`src/lib/motion.ts` has the two curves and `useReduceMotion()`; the 20 rules are in
`IOS.md`.

- Under 300 ms. Transform and opacity only, on the native driver. Closing is
  faster than opening. Anything that moves can be interrupted.
- With Reduce Motion on, movement becomes a short fade or nothing.
- Every `Pressable` shows that it was pressed.
- Section change: a crossfade, the picture tabs staying put. Loading to content: one
  short fade on first load. A saved heart pops once; unsaving does not. A wrong
  code shakes its message. A revealed number fades in where the lock was, and
  screen-reader focus moves to it.
- The loading logo is the one long movement: small drawings gather into the BNB logo
  once and then hold still. With Reduce Motion on, the finished logo shows at once.
- Never animate prices, counts or text. No shimmer, no confetti, no looping
  decoration.
- No new motion library or haptics without asking.

## States

- **Every list has four:** loading (still skeleton), empty, error with "Try
  again", and filled. Offline keeps the old data.
- Empty, error and done use one panel: a round icon, a title, one
  sentence, at most one main button.
- "You're offline" is only for a request that never left the phone; one that timed
  out says it is taking too long. A server's own refusal is shown in its words.
- Busy keeps the button's words and adds a spinner. Disabled is grey with muted
  words. Errors are announced.
- Removing something offers Undo where the server can undo it.
- When the API refuses this version, one page replaces the app. A link nothing
  matches says so and offers Home.

## Platform differences

One design, both phones. These are the differences.

| | iPhone | Android |
| --- | --- | --- |
| Back | Arrow or chevron, and the edge swipe | Arrow, system back and predictive back; closes a sheet or a step first |
| Keyboard | Sheets and scroll areas keep the field and button above it | The window does not shrink (edge to edge), so `useKeyboardInset` does it |
| SMS code | `oneTimeCode` autofill | `sms-otp` autofill |
| ⋯ menu | SwiftUI menu | Sheet listing every action |
| Alerts and pickers | System, light | System, light |
| Map | Apple map, light | None until there is a Google Maps key; "Open in Maps" stays |
| Take a photo | Yes | Android 10 and later; below that the sheet offers only the phone's photos. The camera is declared optional |
| Pinch to zoom a photo | Yes | No: a tap switches between filling and fitting |
| Pull to refresh | System | System, coloured by `refreshColors` |
| Store named | "App Store", never "Google Play" | "Google Play" |
| Side bars (iPhone Duo) | Every stack screen keeps clear of left and right safe areas; photos run edge to edge | Not applicable |

The segmented control is drawn by us on both phones: the iPhone system one cannot
look like the board.

- **Views that fade, turn or switch off** (Android). A plain `View` whose opacity, transform,
  `pointerEvents` or screen-reader state changes while it is on screen needs `collapsable={false}`.
  Without it Android adds and removes the native view as the style changes, and can crash moving
  its children ("View already has a parent"). `Button` had this fault; a page that switched such
  a view quickly crashed within a minute, and not at all with the prop (25 Dec 2026, RN 0.86.2).

## Where the drawing is not followed

Agreed with the owner.

1. Notifications say "New enquiry" with an icon, never a person's name or photo.
2. No "Verified seller" label: the server has no such field.
3. Trade photos are pictures of the trade, never captioned as that business's own
   work.
4. "Reveal number" always opens a confirm sheet first.
5. No drawn number pad: the phone's keyboard, keeping SMS autofill.
6. iPhone says "App Store", never "Google Play".
7. Touch targets are 48, where page 4 draws some at 44.
8. Rental and PG step 6 keeps amenities and rules.
9. Furnishing states the real minimum: 1 item semi-furnished, 3 fully furnished.
10. No tab bar on pages of one thing (home, product, shop, business, photo).
11. The iPhone keeps its glass tab bar; page 4 draws only the white one.
12. A cement product shows its own photo. Everywhere else, and when there is no photo, plain bags only: no brand's bag stands for cement in general.
13. City search offers any city in India and says honestly when it has no homes.
14. The business page keeps the number reveal as well as "I'm interested".
15. No push at launch: the ask screen and the switch stay hidden. Premium stays
    hidden. Cart, checkout and orders stay off.
16. Names, prices and counts on the boards are examples. Show only real data.
17. No star ratings, delivery times or claims the API does not give.

Decided while building, for the owner to confirm:

18. Buy and Rent results are not called homes, because the lists hold shops, plots
    and PGs too: "16 for sale", and "properties for sale" in sentences.
19. Without a pincode a material shows its name and no price; the page asks for the
    pincode once, with a button that opens the pincode sheet: a field drawn in the
    page sat behind the keyboard.
20. A rent that is not the whole home says so in its title, so that a room's rent
    is not read as the flat's: "Room in 3 BHK flat" (the poster is looking for a
    flatmate) and "Shared 3 BHK flat" (let on sharing basis). Home, Search, Saved,
    similar homes and the property page all use these words.
21. A saved search says "See homes" only when its types or bedrooms rule out land
    and shops; otherwise "See listings", a plain "For sale" included. Compare
    follows the same rule.

Decided while building the added screens (2026-12-25), for the owner to confirm:

22. A row chosen in Find your pincode is amber with a navy outline, as drawn, not the
    blue tint of `RadioRow`. The one exception to that part.
23. No "Use my location": the app asks for no location permission.
24. Verification takes photos only, not PDFs, and a finished job needs a photo.
25. No "Verified" on an expert or a builder unless the server sends it. A RERA number
    our team has not checked says so and points to the state's website.
26. Area prices never say "median of N": the server does not send N. They also say
    that every size and type is counted.
27. The payments estimate shows only for a flat or villa that is for sale.
28. More filters has no "homes by size" bars, because they would read as real counts.
29. Prices in Materials filters read "For one unit, including GST", not "For one bag".
30. Directions says that buyers see all of it, and to keep the door number for the
    private box. The drawing says only "Shown on the listing".
31. Change your number asks for a code from the number you have now before it takes the
    new one, and says that other devices are signed out. Neither is drawn.
32. Become an agent leaves out "It takes a few minutes" and "Nothing new to sign in
    to": the first cannot be shown to be true, and the application is on the website.
33. An answer to a buyer says "This answer goes to nobody else". The drawn "Nobody else
    who answered gets your number" is false when the post shared it.
34. A new message to our team is a form in the app, not the website's, and has no
    subject to choose.
35. The location step of an edit says that changing the place removes the Verified badge.
36. A blocked account keeps every button. Any that would send or change something opens
    the notice that says why it cannot (`BlockedNotice`), in the same sheet.

Decided while building page 4 (2026-12-27), for the owner to confirm:

37. The home filter reads "Checked by Buy N Build", because the server's answer to it
    includes agents, and only an owner's home may be called verified. An agent's home says the
    same words under More details. The website uses the same words.
38. Send code and Sign in stay pressable and say what is wrong; page 4 greys them out.
39. Dates and visit times are typed, with no picker.
40. A Yes or No question in the post form is a switch, as drawn. After a No it also says
    "Your answer: No", because a stored No shows on the listing.
41. An application to be an agent shows the general steps. The server sends one status,
    not one for each paper.

## Content rules

- Plain English in sentence case. No middle dots joining facts, no em dashes.
- **Locked phone numbers are absent, not hidden.** Not in props, state, logs or on
  screen, not masked or blurred. The number arrives only after
  `POST /v1/contact-reveals`.
- **No star ratings anywhere.** Nothing can write a review yet, so every rating in
  the data is seed data.
- **No invented discounts or "was" prices**, and no delivery-time promise.
- Materials show price ranges and take enquiries, not orders.
- **Services use "I'm interested"**, not booking or prices. The business sees
  counts, services and areas, never the person.
- **Counts come from the API.** Where it gives none, show none.
- Money is formatted only by `packages/utils`.
- **Sample content on the boards** is never shipped and never used in store
  screenshots (App Review 2.3).

## Platform rules we design against

Checked against the official pages on 2026-11-19 unless a row says otherwise.
**Must** = a store review or policy rule; **should** = platform guidance.
Re-check before a release; these pages change. They were not re-read for page 2.

| Rule | Kind | Source | What it means here |
| --- | --- | --- | --- |
| Apps that let people create an account must let them delete it in the app | Must | [App Review 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage) | Account › Delete account. Google Play also wants a web link: `/delete-account`. |
| Unlocking features or subscriptions must use in-app purchase | Must | [App Review 3.1.1](https://developer.apple.com/app-store/review/guidelines/#payments) | Premium uses store billing. Materials are physical goods, paid outside it ([3.1.3(e)](https://developer.apple.com/app-store/review/guidelines/#payments); [Play Payments policy §3](https://support.google.com/googleplay/android-developer/answer/9858738), checked 2026-12-13). |
| Don't copy another app's UI | Must | [App Review 4.1](https://developer.apple.com/app-store/review/guidelines/#copycats) | References give patterns only, never their look. |
| A tab bar is for navigation, not actions | Should | [HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) | The detached tile opens a place (Sell hub, search, interests), never performs an action. |
| Don't hide or swap tabs | Should | HIG: Tab bars; [Android: Navigation bar](https://developer.android.com/develop/ui/compose/components/navigation-bar) | Each section keeps the same bar. |
| Live Activities: under 8 hours, no ads, nothing sensitive on the Lock Screen | Should | [HIG: Live Activities](https://developer.apple.com/design/human-interface-guidelines/live-activities) | Delivery tracking only, not built. |
| Edge-to-edge, system bars respected | Should | [Android: Edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge) | On in `app.json`. |

**Departures the owner approved with page 2** (not checked again against the
pages above): our own floating bar in place of the system tab bar (on Liquid
Glass since 2026-12-25), and our own confirm sheets in place of system alerts where a board draws
one.

## Open

- Verify Google Play's account-deletion and billing rules (pages did not load).
- iPhone upgrade screens must use Apple's purchase sheet.
- Nearby places on a property page: drawn, not built. It needs a Google Maps key.
- "Photos of your work" inside Edit business: a page pushed from that modal may open
  underneath it on iPhone, so the list is reached from the business card instead.
- The product and the property photo viewers handle photo height in different ways.

## Decision log

Newest first. Screen numbers in older entries are the canvas "Redesign v2" list.

**2027-01-02, the gaps between the app and the website closed.** Asked for by Satvik: every section works as
it does on the website.
- Filters: "Posted by" has the website's four choices, and "Ownership checked" is its "Verified listings only".
  Room sharing shows for PGs, "RERA approved or registered" for homes for sale and land, Ownership for homes for
  sale. With two amenities picked, "Any one of them is enough" appears. Buy and Rent offer the same types.
- Save search waits for the saved list, so it never replaces a search it cannot see.
- Posting: "Referral code (optional)" for agents and builders on the first step, fixed once the draft is saved.
  A refused code stops Next; a check that could not run does not. Commercial rentals are asked for Ownership.
- My listings says "Verified by Buy N Build" or "Not verified", not on drafts or for registered agents and
  builders. Manage has "Add your papers". Photos our team removed are named, with the reason.
- Leads: Any time, Last 7 days, Last 30 days. No download: it would carry buyers' numbers out of the app.
- Material search: with words typed, the chips are the categories that have a match. A size or grade not sold
  with the other choice is dashed and opens the nearest. "You may also need" ends the product page.
- A shop's closed enquiries keep Call, and the list rereads itself on a push and on coming back to it.
- Businesses are newest first, as on the website; the hidden rating order is gone. Their page shows services
  without prices, stated qualifications and languages. An expert's page shows past work.
- A property's architect links open Architects under Expert consultants.
- "Hear the owner describe this property" is a card with one Play or Pause button. Nothing downloads until Play,
  and it stops when the page is left.

**2027-01-02, Services' categories are the website's cards.** Asked for by Satvik. Each category is a white
card with a line icon, its name and, where there are services to choose from, a chevron. Tapping it opens those
services in a tinted panel under the section's cards, pointing at the card, with "All …" and Collapse; one panel
a section. A card with nothing to choose goes straight to its list. Services' Home and All services show every
section; Home's Search link opens All services. They come with the app, so Home shows them while the businesses
load or fail. This replaces the trade photos under "Find by trade", the chips and
photos and the sheet of kinds on All services, and the Expert consultants row: experts are a card now. Words,
order, icons and sections are the website's, so "Travel and more" is Travel and Other again. Colours stay the
section's green. Three to a row where the website has two on a phone, to save space; two under 340 wide or past
1.1 text size (a panel's services as soon as text is enlarged), one past 1.6, with the panel straight under its card. Architects are under Expert consultants
only, as there; the trade keeps its chip in Search. A kind of expert is searched by every word the website uses. Florist
has a leaf, because our `heart` is drawn as a bookmark.

**2027-01-01, the enquiry sheet's prices include GST.** Under each shop: "₹486.40 incl. GST", with the
product's own rate, as the product page shows it. It no longer says "before GST".

**2027-01-01, Account's selling row follows the shop.** "Sell materials" reads "Manage your shop" once this
account's shop is approved. Both open the website's seller page.

**2027-01-01, Help has a Call us row.** The support number sits under the label, in the card above "About us",
signed in or not. The number is the website's own, from `packages/contracts/contact-details.ts`.

**2027-01-01, what an approved agent is told about points.** "You earn points when a property someone else
posts with your code passes review." It replaces "Post properties and earn on every listing", which is not
how points work: an agent's own listings earn none.

**2027-01-01, one send is one card in the shop's Enquiries.**

- Several products sent together: "3 products", each with its quantity, one note, one Call and one set of
  status buttons. The big quantity heading stays only for a single product.
- While alerts are off on this phone, Account's own "Messages on this phone" switch sits above the list
  with "Turn this on so you know when a buyer asks." The empty list mentions a notification only when on.

**2027-01-01, one send is one card in My enquiries.**

- Several products sent together: the date, "3 products", the pincode, the note once, each product with
  its quantity, then the shops. A product names its shops ("Only to ...") only when they are not all of them.
- A product row opens the product, which is where "Ask another shop" led. A single product keeps its card.

**2027-01-01, "Your list": ask shops about several materials at once.** Only while ordering is off.

- A fifth Materials tab, **List**, spoken "Your list, 3 items". The page: the pincode, one card for each
  product (photo, price range, how many shops, a minus button, a box to type in, a plus button, Remove),
  then **Ask shops for a price**. Quantity starts empty. Remove and Clear have Undo. At most 20 products.
- The sheet: up to 5 shops, one optional note, one Send. Who gets the number is named just above Send and
  does not scroll away, except with large text, where it would leave the shops no room. After sending it
  says who will call, and what stays on the list. A guest signs in and taps Send again.
- A product card has one button, **Add to list**, then **See your list**. A card for several sizes says
  **Choose a size** and opens the product. Shelf, search, home and shop cards no longer say Enquire.
- A product's bottom bar is **Enquire** (`secondary`) and **Add to list**. The price left the bar, because
  three things do not fit on a small phone; it is still the first card. With no pincode, Add to list alone.
- **Enquire** stays on the shop header, on each shop's price row and on the product page.
- No list button in the product or shop headers: the card and footer buttons open the list.

**2026-12-31, on Android one damaged photo no longer loses the others.** The app now prepares each photo itself, one at
a time, and the page says how many were left out, why it may be, and that the others were added. The copies carry no location.
The full-size duplicate the picker leaves in the app's cache is deleted once its photo is dealt with; the person's own photo is never touched.
A photo the phone cannot hand over at all (kept online with no connection, or no free space) still stops the whole pick, as every failure does on iPhone;
the duplicates already made for that pick stay until Android clears the cache.
On both phones: where one is chosen the words are about one, an earlier paper that did not go up stays ("Try the earlier photo
again"), and a video that cannot be read may be damaged.

**2026-12-31, words and small faults found by posting a home and saving some.**

- **A photo the phone cannot read** is no longer blamed on the connection alone: "A photo could not be read, so none were
  added. It may be damaged, or kept online and not on this phone. Choose again without it, or check your connection."
  The picker hands over every photo or none, so the good ones cannot be kept. On Android they now are: see the entry above.
- **The clock on your own listing** is dark in the light theme while the pale strip is open, scrolled or not.
- **What stops the photos step names what can be done:** "Remove photo 3 to go on" when that photo can never go up, "Fix"
  when it can be sent again. The app says "Try again" where the shared sentence says "Retry", as its button does.
- **A removal from Saved that fails names the home,** "3 BHK flat, Keshwapur was not removed.", and its Undo goes. A home
  since rented out shows its rent with "a month", as the other cards do.

**2026-12-31, small faults found by trying the app: a false warning, large text and a few words.**

- **Leaving a new requirement asks nothing,** because the phone keeps it and it is there next time. This replaces "Close
  still asks" just below. "Clear the form", an underlined link under the last card once something is filled in, asks and then
  empties it. The warning stays while changing a posted requirement, and where the phone could not keep the answers.
- **At large text the yard card stacks:** past 1.15 times the normal size, the same limit as a business's row, the name
  has the whole width, with the price and then Enquire under it. Nothing moves below that size.
  A note's button ("Post your need") and Remove on a saved home that is gone do the same past `stackFromScale`.
- **Every slash in a trade's name has a space on both sides,** and "Road roller with operator" is one, like its neighbours.
  Here and on the website; the category ids, the saved interest names and the addresses are as they were. The headline
  the website writes for a new business uses the new words, and older headlines are shown with them.
- **Words that send someone to the last tab call it "the You tab",** its name in the bar, never "Account".
- **"No photo yet" on a project card starts at the top once text is larger than normal,** so the stage does not cover it.

**2026-12-31, four small extras: a reason, an Undo, a kept form and a kept category.**

- **Show shops says what it waits for.** Until the pincode is whole, the line under the box is "Enter a 6-digit pincode to
  use Show shops.", which a screen reader also hears on the button. The words are the ones beside Show on Services.
  Once it is whole the line is "Tap Show shops to see who serves this pincode.", or where the number came from while it is
  still the account's. On "Find your pincode" the line stands above the button: "Pick an area to use Show shops."
- **Removing a home that is no longer listed shows Undo too,** in the same bar: "Removed <title>". The server does not
  save a home that is not listed, so the removal waits on the phone, as a saved search's does, until the next removal,
  leaving the list or the app going to the background. Undo puts it back in its place. Rejected: asking first, which
  every other removal on Saved does without.
- **A new requirement is kept on the phone until it is sent,** as a new business listing is, so closing the app does not
  lose it. Close still asks "Discard your changes?"; Discard, sending and signing out clear it. Changing a posted
  requirement keeps nothing: what was posted is still there to start from.
- **The category chosen on a shop's page is in its address** (`/shop/<id>?category=<slug>`), as on the website. One the
  shop does not have shows everything.

**2026-12-31, Projects beside the deals on Properties and Search.** Both rows are now Buy, Rent, PG, Projects, Commercial,
the order on Home. The owner looked for projects there and found none. This replaces "No Projects chip on Search"
(2026-11-20), from before the app had a list of projects.

- **It opens the list of projects**, for the same city, and from Search with the same words. It is never shown as chosen:
  projects are not listings, so there is nothing to filter on the page it is on.
- **Back returns to where it was tapped.** The lists of projects and of builders are in both the Home and Search tabs.
  "Browse properties" on an empty list opens Properties in the Home tab, as "Browse homes" on Saved does.
- **The row on Properties scrolls sideways**, as on Home and Search, since five pills do not fit one line.
  Search's pills have 12 at the sides on every phone (`isTight`): at 16, Projects ended at the edge and hid that
  Commercial follows.

**2026-12-30, Close stays in view on the posting form.** The bar with Close is pinned on every posting step, the
furnishing page and the documents page; before, it scrolled away. The step count and the question still scroll, to leave
room for the answers.

- **What stops Next is said in the order of the page.** The bar at the bottom names the highest problem, the one the page
  scrolls to, then the next one down.
- **Large text (`isCramped`) with the keyboard open:** the bar leaves its red line out, so the field being typed in can be
  seen. The same words are under the field.
- **Undo on Saved homes** goes when that list is left.
- **Text size changed while the app is open:** Android now draws each page afresh, as iPhone does, which also clears what
  was not yet saved on it. Android tells the app only when it is next opened, so a change made from the quick settings
  waits until then. A photo picked in between is saved, but shows only once the form is opened again.

**2026-12-30, a dark theme the person can choose.** Account has Appearance: Light, Dark or System, for a guest too,
kept on the phone. Light stays the default, so a phone set to dark still opens the app in Light. The colours follow the
website's dark look: a navy ground, lighter navy cards, and each section's own colour, deeper, on its header and buttons.
This replaces "Rejected: carrying dark and light together" (25 December).

- **Every colour comes from `useColors()`.** A module-level colour cannot change with the theme. What is the same in both
  themes on purpose: the opening logo (the brand's orange) and the white paper under a floor plan.
- **A filled bar or slider is `accent`, not `action`.** On dark cards `action` is too close to the empty part.
- **The clock** takes the colour of what is behind it; over a photo it needs `ClockShade`.
- **Changing it never restarts a screen**, so a half-filled form stays as it was.

**2026-12-30, uploads say how far they are.** Every upload (photo, floor plan, video, paper, job photo) shows a
percentage and can be cancelled until the last of it has been sent. A dropped video piece is sent again, up to three
tries. Rejected: a drawn progress bar, which the boards do not have.

- **Removing a photo or floor plan that is already up asks first**, in the app's usual question card. One that never
  went up is taken off at once.

**2026-12-29, what a person is told, and lighter pictures.**

- **A refused save says why.** A heart, Save or Remove that flips back opens the phone's own alert ("Not saved" or
  "Not removed", then the server's words). The Saved tab keeps its line under the Undo bar. Rejected: a message
  beside each heart, which a card has no room for.
- **Thumbnails load the 480 copy:** a sold or rented home on Saved (72 by 72 pt), the row of other homes (190 by
  122 pt, a little under three pixels a point across on a 3x screen) and Compare's columns (120 pt tall, about 105
  to 170 pt wide). Rows in a list and full-width cards keep the 1600 copy, because 480 looks soft there.
- **Three empty pages got their one button:** no answers from buyers goes to the board ("See the board"), no
  numbers seen goes to "Browse homes", and a material no shop sells offers "Ask our team".
- **Undo on Saved jumps to the top when the phone asks for less motion,** in place of scrolling there.

**2026-12-27, small leftovers from the page 4 build.**

- **Enquiries with no shop:** an account with no approved shop gets "No shop on this account yet" and a
  button to the website, with no status filters and no "Try again".
- **Support from the bell** opens in the Account tab of the section, keeping the tab bar. From Properties,
  Back then lands on Account, as other rows that open another tab do.

**2026-12-27, first look on an Android 17 phone.** Three faults a browser does not show:

- **Labels lost their last word** ("1,950 sq ft" showed as "1,950 sq"): React Native 0.86 on Android 15 and
  later. `plugins/whole-words.js` turns the cause off for the whole app; no text style works around it.
- **The bell's count sits on the bell's corner**, not beside it.
- **The code boxes' real field** has almost clear letters, because Android draws `transparent` ones in grey.

Satvik also asked for the logo animation at every normal opening, not only a slow one. It plays once until the
logo is whole (3 seconds). Srujan asked for a loading sign as well (27 December): the first page loads under the
logo, which stays with a small spinner until the page is ready, 7 seconds at most, so the app does not open on
grey blocks. A link or a notification skips it. With Reduce Motion the finished logo stands still, only while the
page loads. The house and "Made for
Hubli and Dharwad" at its foot are gone, as Satvik asked.

**2026-12-27, every page 4 board compared with the app.** What was decided on the way:

- **Three new pages from boards**, all on requests the server already answers: `/areas`
  (prices by area; the first five areas are asked for one at a time), a material's shops
  side by side, and the offline help on Home.
- **Search has its filter pills in the coloured header**, and "Show more" with "N of
  total". A home card is photo, price, type, place, facts, who posted it, then Visit.
- **The photo viewer is dark.** Contact from it opens the same confirm sheet, and the
  sheet stays open to show the number or the reason it was refused.
- **Red buttons are solid** and confirm sheets are a centred card. Reverses "a red outline,
  never a red fill". Cancel order and Start over use it, not the phone's alert.
- **Sell:** a pale header while something waits for our team; "Add your papers" and
  "Papers checked" in place of "Get verified", because papers alone do not give the mark.
  The website still says it the old way.
- **Services:** jobs two to a row, no "Verified" on a tradesperson or an expert.
- **Materials:** the seller is a "shop"; orders have a search; a placed order says so in
  green on its own page; the order page never says it is paid before the provider does.
- **"sq ft" everywhere**, through `src/lib/area.ts`. `packages/utils`, which the website
  shares, still writes its own form.
- **The opening splash is orange with the white logo.** It needs a new build to show.
- **A chosen filter pill in a header has a tick**, because a coloured header hides its
  outline. Page 4 ticks only form answers. Other filter pills have none.
- **Confirm cards put the action first**, as most boards do. Cancel order puts "Keep
  order" first, as its board does (`isKeepFirst`).
- **Orders has its own signed-out page**, like Sell. It asks the server for nothing.
- **The basket has Clear**, behind a confirm question, and hidden while an order is still
  waiting for an answer.
- **Edit profile shows an error when a field is left**, and the button says what to fix.
- **An office for sale has a "What it costs" card.** No loan rows: rule 27 still holds.
- **A sold home's photo is grey** on iPhone and on Android 12 or newer; older Android keeps
  the colour.
- **Sign-in, support, Premium and profile stay orange**, the colour outside the sections.
- **Removed as unused:** `HouseShape`, `InfoPanel`, `MediaRow`, `StatTrio`, `BarButton`
  and the trade photos.

**2026-12-26, page 4 replaces page 2, asked for by Satvik.** Every screen takes its look
from the page 4 boards. No feature or rule went.

- **Reverses the page 2 look:** house shapes, tinted headers with cards lifted over them,
  cut-out pictures standing on a line, navy for whatever is chosen, and the detached tile
  in the tab bar.
- **One colour per section** (blue, orange, green), chosen over page 4's orange everywhere.
  Inner screens keep their board's layout and wear their section's colour.
- **Onest replaces Inter and Manrope.** It has no rupee sign, so the phone draws ₹.
- **Left out because the server cannot say it:** star ratings, discounts, delivery times,
  distances, free days, fixed prices for small jobs, booking a visit, a shared lorry.
- **Rejected: drawing those with sample values.** A screen that looks finished and is not
  true is worse than one that says less.

**2026-12-25, the added screens, approved by the owner on page 2 and built the same day.**
Page 2 gained boards for what the website had and the app did not. All are built
except nearby places.

- **Services:** every trade the website lists, neighbourhoods, "What do you need?",
  past work, experts, and the pages that look after your business.
- **Properties:** projects, builders, compare, the payments and affordability
  calculators, area prices, video links, more filters, recently viewed, messages to an
  owner, more about the location, photos from the camera, and leads for one listing.
- **Materials:** filters, find your pincode, ask our team, product photos, the shop's
  enquiries, your own enquiries, and Report this shop.
- **Account:** change your number, help and support inside the app, About us, Become an
  agent, and what a blocked account can and cannot do.
- **Buyer requirements:** answer a response, and the people who answered you.
- **Reverses "messaging a property owner is not built".** "Send a message" sits beside
  the number reveal and uses the project enquiry's sheet.
- **Reverses "no camera".** The app now asks for the camera, only when "Take a photo" is
  tapped. The store forms and the privacy text have to say so before a release.
- **Only on the website:** the agent application, the help articles, a shop's catalogue, orders
  and earnings, an agent's earnings and projects, and quotes for service requests. All open from
  the app. Listing as an expert is website only until the app's form is built (2027-01-02).
- **Rejected: changing the number with a code from the new one only.** A signed-in
  session alone must not be able to move an account.

**2026-12-25, clearer glass and a bar to slide on, asked for by the owner after using it.**
On a real iPhone 14 Pro Max (iOS 27.2) the bar looked white, and it only took taps.

- **Reverses the 25% white below.** Now 14%, with a lighter pill (8% `ink`): the least
  that keeps 4.5:1 for a label over solid navy at the clearest iPhone setting (4.6:1
  measured there, the selected label being the lowest).
- **Reverses "animates nothing".** The pill slides, as on Apple's own bar.
- **iOS 26 goes back from a swipe anywhere on the page**, and took a slide on the
  Services bar for one. Swipe-back now starts only above the bar (`swipeBackLimit`).
- **The drop's movement follows WhatsApp's bar**, recorded on that phone: rise, grow, stretch.
- **Rejected: the drop over the labels**, as Apple draws it. It bent the names past reading.
- **Rejected: swelling the whole bar** as well. iOS then drew the grown names blurred.
- **A long press no longer opens a tab.** It did so under a finger resting before a slide.
- Checked on the iOS 27.3 simulator, white bar included. The owner tried the slide on a real
  iPhone in version 4 and approved it. Not yet tried on Android.

**2026-12-25, glass tab bar on iPhone, chosen by the owner from three pictures.**
Our white bar, Apple's own tab bar, and our bar on Apple's glass were shown side by
side; the owner chose the third.

- **Reverses "the same on both phones"** for the bar's surface only. Shape, places
  and the navy tile stay the same.
- **Rejected: Apple's own tab bar.** It cannot draw the navy tile, so Sell looked
  like any other tab.
- **Tint of 25% white.** With none, the labels were too faint over the navy Leads
  card on Account. At 60% the glass no longer showed.
- Measured on Account over that card, the hardest page: about 5.4:1 at the
  hardest spot. The words behind still show faintly between the labels.
- Checked on the iOS 27.3 simulator. Not yet on a real iPhone.

**2026-12-25, two fixes from the first test on a real phone (a Redmi).**

- **Leads, My listings and Interests opened from Account stay in Account**
  (`my-leads`, `my-listings`, `my-interests`, in any section), so Back returns
  there. They used to open in the Sell and Interests tabs, and Back ended on
  those tabs' first screens. Extends the 2026-12-23 `/inbox` decision. Opened
  from Sell or the Interests tab they are where they were. Saved still switches
  to its own tab: it is one.
- **The room under a big heading is a whole number of the screen's pixels**
  (`wholePixels`), at most one pixel more than drawn. On screens where 5 came to
  13.75 pixels Android drew none of it and cut the tails off "g" and "y".
  Rejected: taller lines, which would spread every two-line heading.

**2026-12-25, page 2 screens: what was decided while wiring them.**

- **Two more type sizes, 76 and 40.** Sell's one big count and the guest headlines
  on Saved and Sell. Both were set in 46 until now, smaller or larger than drawn.
- **Saved: a home left alone at the end of the list is drawn large**, like the
  first, since it has no neighbour to sit beside.
- **Notifications: an unread row under Earlier keeps its "New" chip**, which the
  board draws only under Today. When there is nothing under Earlier yet and older
  ones exist, a "Load older" link stands in for scrolling to the end.
- **The sign-in card names whoever posted the listing** (owner, agent or builder),
  and on land and commercial listings says "You come back to this page after."
  Board `BrandOwnerSignIn` draws an owner's home.
- **A property's photo is as tall as its contact state leaves room for**, and
  similar homes are smaller when signed out.
- **Two buttons of a confirm sheet stay side by side on a 320 wide phone.**
- **PG charge tiles are set in 14 with 9 at the sides**, as their board draws six
  long words. Other three-column tiles take 9 at the sides under 340 wide.
- **A tile's one-word label shrinks to fit** rather than breaking in two. When the
  text is enlarged (past 1.15, or at all under 340 wide) three columns become two.
- **A saved search's button says "See listings"** where the search can find land
  or shops (item 21).
- **A shared rent's title says "Room in" or "Shared"** (item 20), for the owner to
  confirm.
- **A lead's sheet keeps a changed status or note through a report:** sending the
  report saves them, and Save returns once it is sent.
- **A plain cement bag under a large card's words is 120 wide and stands at the
  left**, clear of Enquire. No board draws cement there.

**2026-12-25, page 2 shared parts, second pass.** After the first screens were
laid beside their boards.

- **A tenth type size, `price` at 19 / 25 and weight 800**, for small card prices
  and the results count. At 21 a rent or a price range broke on to a second line
  in half a row. Other in-between sizes on the boards (17, 18, 25, 30) still go to
  the nearest style.
- **Buy and Rent count without "homes".** The boards say "4 homes for sale", which
  is untrue of a list with shops and plots in it. PGs and commercial spaces keep
  their own words. The Commercial count stays at 16, and below 412 wide the gaps
  close up, so that a one or two digit count fits beside the order and Save search
  at 360. Longer counts move the two buttons to a second line.
- **No price without a pincode.** "Price on request" said a seller had been asked;
  nobody had. It is now only for a product a seller there has and has not priced.
- **Search cards have each board's own heights** (Buy 336, 280 and 252; Rent 312
  and 224; PG 308; Commercial 404 and 232), and budget bars climb 28 or 26 where
  drawn, 34 on Home.
- **Two photo crops replace the cut-out houses** on Account and Premium. Like every
  bundled picture, their licence is unconfirmed by the owner.
- **Trade pictures are cut where the boards cut them**, so the person stays in
  frame. The electrician is cut further left on the cards of your own business.
- **Blocking asks in a sheet, and "Blocked" is said in one**, instead of system
  alerts. The sign-in card in the contact panel is a house.

**2026-12-25, page 2 light design, approved by the owner; replaces the dark
design.** Colours, type, shapes, shared parts, the tab bar and the screens all
move to page 2 of the canvas, on iPhone and Android together.

- **Reverses the 2026-12-24 entries:** dark only; no shadows, dividers or card
  borders; pill buttons and chips; five type sizes; fields with no outline at
  rest; one grey for every status; fades under words on photos.
- **Reverses the system tab bar**, with Sell in the middle, for a floating bar
  with a detached tile, the same on both phones.
- **Brings back** the 2026-11-19 light-only choice, and adds the house shape.
- **Kept:** orange only on the main button; pages of one thing have no tab bar;
  URL filters; contact gating; no ratings.
- **The owner agreed 17 places where the drawing is not followed**, listed above.
- **Rejected:** carrying dark and light together, which doubles every check
  before a first launch.

**2026-12-24 — Dark design, shared parts and navigation.** The parts every rebuilt
screen is made from, and where pages open. No screen was redesigned.

- **Pages of one thing open over the tabs**, with no tab bar: a home, its photos, a
  product, a seller, a business and Premium. The design draws none there, and the
  space goes to the photo and the main button. This reverses "details keep their tab
  bar" (2026-11-19). Addresses are unchanged. "Search homes", "See all materials"
  and "Set pincode" on these pages go back to the tabs, so they close the page.
- **The Android tab bar is still the system's**, with the design's own icons and 13
  labels. iPhone keeps SF Symbols and its own label size. It takes one label face, so
  the chosen tab's label turns ink but stays at weight 500; the design draws 600. Categories, Services
  Search and Interests stay hidden until their screens are built.
- **Signing in returns to the page that asked**, closing sign-in instead of putting a
  second copy of the page on top. A push tapped on a page over the tabs closes that page
  when it leads to a tab, for the same reason.
- **Buttons gained an icon and two 48 high sizes** drawn in the design: `small` for
  Respond, `pill` for Call and Block.
- **The bell stays in your section.** From Materials and Services it opens the inbox
  in that section's Account tab; `/notifications` would switch you to Properties.
- **A hero has the top fade only where the design draws it:** the three section homes,
  welcome, city and post review. Owner's decision: the look is exactly the design.
- **A hero's text grows down on to the page**, not up out of the fade, and stops at
  1.45 times its size: past that "₹1,25,000" breaks mid-number on a 360 wide phone. The
  section switch's labels stop at 1.6, or "Properties" would be cut off.
- **Narrower phones get slightly smaller text and side margins** (`lib/designWidth.ts`), so
  lines break where the 412 wide design breaks them: about 6% at 393, never past 10%, and
  small print never under 12. Owner's decision, 2026-12-24.
- **A large number is set smaller when it is too long for its box**, never below 20.
- **Underlined links use the ordinary underline.** React Native cannot offset it.
- **Icons are the design's 24.** The ten or so older ones stay on screens not rebuilt yet.

**2026-12-24 — Dark design, foundation.** The owner approved a new dark, photo-led
design. This first step changes colours, type, corners and the shared controls; no
layout or navigation moved. It reverses the light-only choice of 2026-11-19 and
replaces the light and navy palettes, the orange text and the per-platform corners.

- **Dark only, whatever the phone is set to.** Also told to the router, whose own
  light background would show behind a tab before its screen draws.
- **Orange is the main button and nothing else.** Selected chips, ticks, switches,
  progress bars, unread dots, count badges and links are ink. The logo tile keeps it.
- **Fields have no outline at rest**, as drawn. Owner's decision: the look is exactly
  the design, although the fill is only 1.15:1 against the page.
- **States the design does not draw.** Disabled: `raised` fill, muted
  text; the proposed `surface` fill would vanish on a card or a sheet. Busy: the
  fill and the button's own words stay and a spinner joins them; one "Sending…"
  would be wrong on Delete or Reveal. Field error: 2 px `danger` outline, message
  under it. Focused field: a 3 px ink outline set 3 px off.
- **Offline has an icon; empty and error have none.** The spec proposes the
  no-signal picture for any error, which would name the wrong cause. It draws an icon
  on most empty screens; the shared one leaves it off because it does not know which
  empty screen it is on. Each screen can add its own when it is rebuilt.
- **Photo viewer on `page`, not pure black**, with an ink ring on the current photo.
  This reverses the black ground chosen for screen 6; the two are close to the eye.
- **Status pills are one grey**, whatever the tone; only an error's words are coloured.
- **48 is the smallest touch target on iPhone too**, up from 44.
- **Loading blocks stay still.** The pulse is gone.
- **Sheets:** title on the left, then Clear all, then a cross that is still read
  out as "Close".
- **Home's headline is 28, not 48**, until Home is rebuilt: at 48 it does not fit.

**2026-12-23 — Launch fixes from the final audit.** No new pattern; every state is
the existing ScreenState, sheet or field.

- **Notifications in Account.** The first "Your activity" row, "Notifications" with
  "3 unread" when there are any, opens the inbox inside that section's Account tab, so
  Back returns to Account; Materials and Services had no way to it. Its route is
  `/inbox`: `/notifications` from there would switch the person to Properties. Signed
  out there is no row, as with the rest of the group. The Settings row that opens the
  phone's settings is now "Notification settings".
- **Keyboard on Android.** Expo apps run edge to edge, so the window no longer
  shrinks for the keyboard ([Expo: Keyboard handling](https://docs.expo.dev/guides/keyboard-handling/)).
  A sheet now sits on top of the keyboard with its footer button showing, and a
  full-screen form's scroll area (`useKeyboardInset`) ends where the keyboard starts.
- **Sheet header.** Close and Clear all keep their width on one line; a long title wraps.
- **Please update.** When the API refuses this version (426 `APP_UPDATE_REQUIRED`), one
  page replaces the whole app, with a button to the Play Store.
- **Unknown links** open "We can’t find that page" with Go to Home, not the router's own page.
- **Couldn’t check your sign-in.** Opened without a connection, the app keeps the saved
  sign-in: screens that need the account say so and offer Try again, never Sign in, and
  it asks again by itself. The sign-in screen shows the same note above the number, so
  Enquire, Contact and Save do not cost a signed-in person a new code.
- **Offline or slow.** "You’re offline" is only for a request that never left the phone; one
  that timed out says it is taking too long.
- **Services near you.** The pincode box from Materials is on Services too. With a
  pincode the list starts with that district, and Show all areas is one tap away.
  If the pincode could not be looked up, Try again takes that link's place.
- **Post a property.** Android's Back goes to the previous step, as the Back button does;
  on the first step it closes the form.
- **Account → Your activity → Sell materials** opens the website's seller page.

**2026-12-22 — Materials in pages.** The Materials home loads 24 products at a
time. It used to download the whole catalogue: 60,434 rows, about 106 MB. A
search box and category chips, the ones the seller's shop already uses, replace
the category headings: in a paged list a heading would keep growing above the
reader. A product's page is `/material/[code]`, by SKU code, and asks for that
product only.

**2026-12-18 — Buyer requirements.** The website's board and the buyer's own list,
with no new visual pattern: the cards, chips, choice groups, sheet and states are
the ones Leads and the post wizard already use. Navigation: one stack over the tabs,
`/requirements` (My requirements), `/requirements/board` (the board) and
`/requirements/form` (post, or change with `?id=`), all behind sign-in. Entry points
follow the website's: **Account → Your activity → My requirements** (the website's
account menu), the **Sell** hub's "Buyer requirements" section with Open board (the
website's For Owners and For Agents menus), and "Post what you are looking for" on
the empty My requirements list and its header (the website's For Buyers menu). Not
on the tab bar: it is not an everyday action. A notification that links to
`/properties/requirements/mine` opens My requirements. Who may open the board is the
API's answer (403 `REQUIREMENTS_FOR_SELLERS`), shown as "Not open to you yet" with what
is needed, never as an error and never decided in the app. The responder does not
choose whether the buyer's number is shared: the buyer does, and the API returns the
number only with the response, so the board shows a Call button only when it came
back, and says plainly when it did not. The daily cap on shared numbers (429
`SHARED_NUMBERS_DAILY_LIMIT`) says that nothing was sent. Deleting a requirement asks
first (it takes its responses with it); closing is the gentle alternative.

**2026-12-18 — Managing a posted listing in the app (parity with the website).** No new
visual pattern: every piece reuses one the app has.
- **Edit** is the posting wizard opened on the posted listing (`/sell/property?edit=<id>`), from
  "Edit listing" in a row's ⋯ menu for any listing but a draft, a taken-down one or an archived one
  (the website's rule). "I am" and rent or sale are shown read-only under "Fixed once posted"
  rather than as controls, as on the website. Each step saves only the answers that changed. The
  review's button reads "Save changes", and a one-line note under the heading says what an edit does:
  an owner's live listing stays live; an agent's or builder's goes back to our team when the price,
  area, location, title or description change. After the last save the app uses the server's own
  answer (`pending_review`), not its guess, to say "Our team checks them before your listing shows again."
- **Taken down:** the row always says why ("Why it was taken down", or that no reason was kept) and
  offers a secondary "Post again with these details", which starts a new draft from the old answers.
  Photos are not copied, and the line beside the button says so, with the 30-day rule for a take-down.
- **My listings** loads 25 at a time with a quiet "Showing N of total" and a "Show more" button; no
  infinite scroll, so the list never jumps under the thumb.
- **Refusals** (agent posting as owner, listing cap, storage quota, oversize photo, contact details)
  use the server's sentence, under the step and on the exact answer; a photo that can never upload
  says why instead of a silent failed tile.
- Notification links: only a real listing code opens the in-app listing screen; any other website
  page opens the website, never a "no longer listed" stand-in.

**2026-12-16 — iPhone Duo: the phone layout, kept clear of the side bars.** No new
layout and no new visuals. On the Duo iOS stands the tab bar and the status bar down
the right edge, so every stack screen keeps clear of the left and right safe area
(`sideSafeScreenLayout`, zero on an upright iPhone). Home and property details keep
their photo edge to edge and inset only their words and buttons; the photo viewer
insets its top bar and stays on the same photo when the screen changes width. Content
fills the open screen; a split view or a narrower reading width is not decided.

**2026-12-14 — Materials take enquiries, not orders, and show price ranges.** The app's half
of the website's change (#270; DECISIONS.md, same day). Delivery isn't ready, so while
`EXPO_PUBLIC_MATERIALS_ORDERING` is unset the Materials section has no Cart or Orders tab
(Orders hidden too since 16 Dec; order notifications open the website), and the cart and checkout
routes send anyone who reaches them to the Materials home. Their code is kept to come back. The
flag is fixed per build, so a tab never comes and goes in use. Every product shows its range with
GST ("₹430 – ₹480 / bag incl. GST", worked out on the server) and **Enquire now**, never one
seller's exact price, MRP or discount. On the product page the sellers are names only, in
alphabetical order, because cheapest-first would give the prices away; each opens that seller's
shop. Enquire now is a sheet: the sellers near the buyer who sell it (in-stock ones ticked, up to
five), an optional quantity and note, and a line saying the buyer's name and number go to the
sellers picked. Signed out, its button reads **Sign in to send** and comes back to the screen.
The Materials home adds **Sellers near you** under the pincode: one card per shop, swiped
sideways so the product list keeps its place, each with three products and their ranges,
**Enquire** and **See all**. A seller's shop (`/shop/[id]`) lists everything they sell to the
pincode as rows, with category chips and **Enquire with this shop**. Rejected: a Sellers tab (a
fifth materials tab for one list) and a grid of product cards (rows read the range and the button
at a glance, as the website now does).

**2026-12-14 — Checkout holds after a dropped connection (screens 16, 15).** The app's half
of the website's fix (#262). Each seller's order keeps one idempotency key for the whole
checkout, in memory, until it is placed. After an unanswered request (a dropped connection, a
5xx, an unreadable reply) checkout holds: delivery details and the slot lock, and so do that
seller's quantity and Remove controls on checkout and the cart screen, and Add for that seller on
the product page, each with a note saying why. **Start over** asks first in a standard alert ("Start a new order?", Cancel / destructive
Start over). Sign-out and account deletion now empty the cart and the last request, which held
the previous buyer's name, phone and address. Checked 2026-12-14:

| Guidance | Kind | How it's applied |
|---|---|---|
| [App Review 2.1](https://developer.apple.com/app-store/review/guidelines/) app completeness | Must | The hold never dead-ends: Place order stays pressable to check, and Start over always works. |
| [HIG: Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts) | Should | A specific title, one short message naming the risk, Cancel titled "Cancel" with the cancel role, no default button, destructive style on Start over because the unintended effect is a second order. The HIG prefers an action sheet for a choice the person started; with two choices and a real risk the alert is kept, deliberately. |
| [HIG: Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback) | Should | Locked controls are explained where they are: the hold note on checkout and its own note on the cart screen. |
| [HIG: VoiceOver](https://developer.apple.com/design/human-interface-guidelines/voiceover) | Should | The hold message is announced when it appears; locked controls report disabled. |
| [Android: Dialogs](https://developer.android.com/develop/ui/compose/components/dialog) | Should | Cancel is the dismiss action and the alert is cancelable, so back or an outside tap never starts over. Android has no red destructive style, so the message carries the warning. |
| [Android: Semantics / live regions](https://developer.android.com/develop/ui/compose/accessibility/semantics) | Should | The hold note is a polite live region for TalkBack. |
| [Android: Accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps) | Should | Touch targets stay at `minTouch` (48 dp on Android) while disabled; disabled is shown by dimming plus the note, not colour alone. |

Unverified: Material 3's dialog guidelines page didn't load.

**2026-12-14 — Partial refunds on orders (screen 19).** A partial refund leaves an
order paid, so the orders list's status line now says it ("Delivered · ₹1,200
refunded"), the order screen's header reads "Paid · ₹1,200 refunded", and its
summary keeps Total as what was charged with a separate Refunded row: words, not
a minus sign, so VoiceOver and TalkBack read the amount plainly. Text only, no
new control. A full refund still reads Refunded. Only refunds Cashfree completed
count, matching the "Refund issued" push. Guidance relied on: HIG Accessibility
(convey meaning in text, not symbols alone) and Android's accessibility
principles (meaningful text for screen readers); neither page was re-read for
this text-only change.

**2026-12-13 — Cart and checkout split by seller.** Replaces D6's block on
items from two sellers (below): the app now does what screen 16 drew and what
the website does. Checked 2026-12-13: App Review 3.1.3(e) and Google Play's
Payments policy §3 (Play billing "must not be used" for physical goods), so
splitting a basket into several orders changes nothing about how they're paid;
HIG Lists and tables, Buttons, Sheets and Alerts. Material 3's list pages
didn't load, so that part is unverified.

- **Grouped by seller.** Cart and checkout show "Sold by X" sections, in the
  order each seller was first added; the platform's own stock is "Buy N
  Build". With two or more sellers a note says the basket becomes that many
  orders, each delivered separately.
- **One form, one button.** The address and slot are entered once. The button
  says "Place 2 orders" so one tap's result is plain (HIG Buttons: one primary
  action, full width), and no sheet is stacked on the full-screen checkout.
- **Delivery per seller.** Each section has its own delivery line. The summary
  has a row per seller and shows the server's figures only once every seller
  is quoted, so the rows always add up. Placing waits until every seller has
  an answer, and one seller refused blocks the basket, with **Remove these
  items** under that seller.
- **Placing.** One order per seller, one after another. A seller's items leave
  the cart only once that order is placed. A failure partway keeps checkout
  open, scrolls to and reads out which orders were placed, and Place order
  again sends only what's left. Each placed order's idempotency key is
  forgotten, so ordering the same items again is a new order.
- **Ordering closes meanwhile** (2027-01-01). Checkout says "Online ordering is
  closed at the moment.", never "Press Place order again". If an earlier try went
  unanswered, the note sends the buyer to Orders to see if it was placed, and
  VoiceOver says so too. That seller is asked first on the next press.
- **After.** One order opens it, as before. Several open Orders, whose rows now
  say "Sold by X". Push is offered once, after everything is placed.
- **Tap targets.** The cart's quantity and Remove buttons now meet `minTouch`
  (they were 40 pt).

**2026-12-13 — Push on this phone (N4).** Builds screen 20's push card and
Account's switch. Checked 2026-12-13 against Apple's App Review Guidelines
(4.5.4, 5.1.1, 5.1.2), the HIG (Notifications, Privacy, Managing
notifications), Apple's "Asking permission to use notifications", and
Android's notification-permission, channel and runtime-permission pages.

- **Never at launch.** The card follows a first order (after checkout closes)
  or a first saved search. Both Apple's and Google's examples pick this moment.
  The order or search has already succeeded; the card never stands in for it.
- **Reason, then the system prompt.** "Continue" opens the phone's prompt;
  "Not now" and Close skip it. Not "Allow": the next screen is the system's
  (HIG, Privacy). The HIG's one-button pre-alert advice lists camera, location
  and the like, not notifications, and Android asks for a "no thanks" way out,
  so both choices stay. Either answer is remembered and the card never returns.
- **No card when the phone can't ask** (refused, or "don't ask again"), and
  no token is requested.
- **Account › Settings › Push notifications** is a switch, the in-app opt-out
  App Review 4.5.4 asks for. Off tells the server first; if that fails the
  switch stays on and says why. When the phone has refused, switching on opens
  Settings, and the row says "Off in your phone's Settings". The Notifications
  row that opens Settings stays.
- **While the app is open** a push shows no banner and plays no sound; it
  refreshes the inbox and the bell (HIG, Notifications). The app asks iOS for
  alerts and sound, not badges, since it sets none.
- **Tapping a push** opens what its link names, through the inbox's mapping;
  no trusted link opens Notifications.
- **Android channel** "Updates", id `default`, default importance: sound,
  no heads-up. Its importance can't be changed once a phone has it.
- **Not verified:** Play policy pages specific to notifications and the
  Material 3 notifications page did not load. The card's copy is ours; the
  push texts themselves wait on the client (C20).

**2026-12-12 — Checkout: the server's quote in the summary (D6).** Once a
valid pincode is in, checkout asks the server what the basket would cost as one
order, and the summary shows its Subtotal, GST, Delivery and "Total". A ₹0
delivery reads "₹0", never "Free". While it works, Delivery reads "Working out
delivery…" in place of a figure; Apple's HIG Loading page says to "show
something as soon as possible" rather than a blank (checked 2026-12-12). The
Material 3 progress-indicator page didn't render for the check, so Google's
guidance is unverified here. A refusal (a pincode nobody serves, or items from
two sellers; replaced 2026-12-13, see above) shows in the error colour under the summary and greys out Place
order; a failed quote or a signed-out visitor never blocks it, because placing
prices the order again. "Estimated total" and the "final total is on the next
screen" line are gone.

**2026-12-12 — My listings: listing expiry, Renew and Keep it live (X3).**
A listing leaves search 60 days after it goes live (X1). The app follows the
website's rules so the two never disagree.
- An expired listing shows an Expired pill (warning tone) and a note, "Out of
  search. Renew to bring it back." Its ⋯ menu offers Renew and Delete. It does
  not open, because it has no public page.
- A live listing whose date is 7 days or less away, or already past but not yet
  taken down, gets Keep it live first in its ⋯ menu (HIG Menus: important items
  first) and a note, "Leaves search on 18 Dec 2026 unless you keep it live."
  Delete stays last. Both actions renew for another 60 days.
- No Expired filter: expired listings show under All.
- Android ⋯ menu: a bottom sheet listing every action, with Close, back or a tap
  above it to cancel. The system dialog keeps only three buttons (Android
  developers, Dialogs), so a fourth action and Cancel were being dropped. iPhone
  keeps the SwiftUI menu.

**2026-12-12 — Listing detail: a RERA tile (R1).** An under-construction sale
must now carry its project's RERA registration number. The detail screen shows
it as a "RERA" fact tile, only when the poster gave one. It isn't on the search
card's one line, which stays short. The app's post flow never asks possession,
so it never needs to ask for the number; any later form that asks possession
must ask for it too.

**2026-12-11 — Sell hub: a business's true status, and pause, resume, unlist (S4).**
"Your business" rows now read the owner's status, not `publishedAt`, which
stays set after our team pauses a business. Labels: Live, Paused by you,
Paused by our team (with the team's reason), Under review, Unlisted, and Not
live for anything else. Only a live business opens its public page; the others
show a note on why they are hidden. The section gets a loading skeleton and the
same error and refresh states as Your listings.
- Actions live in the row's ⋯ `ActionMenu`, like My listings: Pause and Unlist
  from live, Resume and Unlist when paused by the owner. Nothing from a team
  pause or review, because the API refuses to unlist those. Editing details
  stays on the website for now.
- Pause and resume go straight through: HIG Alerts says not to alert for
  common actions people can undo.
- A change that worked is announced to VoiceOver and TalkBack, in the web
  dashboard's words, because the only visible sign is the pill changing (and
  after Unlist the ⋯ button the owner was on is gone).
- Paused by our team: the note gives the team's reason and says to fix it and
  send it for review on the website, since the app can't edit details yet.
- Unlist asks first in a system alert (HIG Alerts: confirm an uncommon
  destructive action that can't be undone). The buttons are "Cancel", as the
  HIG asks, and "Unlist" in the default style, because the owner chose Unlist
  on purpose (the HIG's Empty Trash example). The ⋯ menu draws Unlist red, as
  My listings does with Delete. Android shows the same two buttons as a dialog
  with confirm and dismiss buttons (Compose dialog docs).
- Sources: https://developer.apple.com/design/human-interface-guidelines/alerts,
  https://developer.android.com/develop/ui/compose/components/dialog.
  Material 3's dialog guidelines page is rendered by JavaScript and could not
  be read: unverified.

**2026-12-11 — Order details: cancel an unpaid order, pay on the website (M7).**
A placed order nobody has paid for gets a "Not paid yet" card in place of the
"arrives with task 3.5" line. It holds two buttons:
- "Pay on the website" opens Your orders on the site. App Review 3.1.3(e)
  requires physical goods to be paid for outside in-app purchase, so linking
  there is allowed. Paying inside the app waits on the Cashfree SDK (D-2).
- "Cancel order" (destructive variant) asks first in a system alert. The
  alert follows the HIG Alerts page: confirm an uncommon action that can't be
  undone, give a safe way out, and don't put the destructive style on the
  button that does what the person chose. We deviate from it in one place: the
  safe button is "Keep Order", not "Cancel", because "Cancel" next to
  "Cancel Order" is ambiguous.

A refused cancel shows the server's reason and reloads the order. A
successful one is announced. The card says unpaid orders are cancelled after
3 days, as the server does. Google Play's rule for paying for physical goods
outside Play Billing was not verified: its help centre needs JavaScript to load.

**2026-12-06 — Screen 20, Notifications, built (IOS.md 2.3).**
Code-led decisions within the approved screen:

- **Bell on Home.** It sits at the end of the brand row and carries an orange
  badge with the unread count ("99+" past 99). VoiceOver reads it as
  "Notifications, 3 unread".
- **Signed out, the bell goes to sign-in, then back to Home.** It does not
  return to Notifications through `?next=`: a guard redirect from inside the
  Home stack left Notifications as that stack's root, with no Back and no way
  home. Once signed in, the badge shows what is waiting.
- **Today and Earlier** use the phone's own calendar day. Times read "9:55 am"
  for today and "5 Dec 2026" before that.
- **Tap marks read, then opens.** Website paths map to app screens where one
  exists (`/sell/listed` goes to My listings, `/account/leads` to Leads,
  `/account/searches` to Saved). Support, seller and agent links open the
  website, so no row goes nowhere. Links that aren't in-app paths are ignored.
- **Mark all read sits in the navigation bar**, shown only while something is
  unread. It updates the list and the badge at once and rolls back if the
  request fails.
- **New notifications don't interrupt.** They join on pull-to-refresh or the
  next visit, never as a banner while the app is open (HIG: Notifications, app
  in the foreground).
- **The push-permission card waits for 2.4.** It needs `expo-notifications`,
  a new dependency. (Built 2026-12-13, see N4 above.)

**2026-12-05 — Screens 13 and 21, Account and Sign-in, built (IOS.md 1.9).**
Code-led decisions within the approved screens:

- **Account never redirects.** Signed out it is still a tab: "Sign in to your
  account", a Sign in button and Legal. The route guard used to swap the tab
  for the sign-in modal, which left Close nowhere to go and hid the privacy
  policy behind an account (App Review 5.1.1(i) and (v)). Sign out leaves you
  on the tab, signed out, still browsing.
- **Rows link, they don't repeat.** My listings, Leads, Saved, Orders and
  Service interests open the screens that already hold them. The old Account
  copies of "Who asked for your number" (now Leads) and the saved-search list
  (now Saved) are gone. Revealed numbers and Blocked people stay: no other
  screen has them.
- **Profile is a header, Edit opens the form** in place. Loading is the
  skeleton; offline and error are screen 22's states with Try again; the rows
  below still work.
- **Not drawn yet, left out:** the Premium card (IAP, IOS.md 3.2), Refer and
  earn, Become an agent and Sell building materials. (Appearance came on
  2026-12-30.) Notifications opens the phone's Settings; Help and
  support, Privacy and Terms open the website in Safari
  (`EXPO_PUBLIC_ASSET_BASE_URL`, which a release build must set).
- **Sign-in:** "Send code", then the code field with iPhone one-time-code
  autofill; six digits sign in without another tap. Resend waits 30 s (the
  server allows three codes before it locks the number). The server's own
  words are shown for a wrong or expired code and a lock; no connection says
  "You seem to be offline". Errors are announced to VoiceOver, and a wrong
  code shakes the message three times in 300 ms, not with Reduce Motion on.
  Terms and Privacy are linked under the button, before anything is sent.
- **After signing in** you return to the screen that asked (`?next=`), not to
  the action: tapping Save or Contact owner again is one tap, and replaying an
  action across a modal would need state the routes don't carry.
- **A wrong code no longer signs the app out.** A 401 on an anonymous request
  (sign-in itself) used to run the "session ended" path and empty the cache.

**2026-12-04 — Blocking and Report or block (task 2.2, App Review 1.2).**
Leads' sheet ends with "Block this buyer"; property details has a quiet
"Report or block" link under the owner card that opens one sheet with both
actions; Account lists Blocked people with Unblock. Tap, never long-press.
Confirmations are the system alert with two buttons (Cancel and Block), so
Android's three-button limit never bites, and after a block the same alert
offers Undo. Blocking is one way and silent: the buyer is not told, and the
reveal and enquiry they try next get the same "isn't available" they would
get for any unavailable contact. Blocked people are named by what the owner
already saw (the buyer's name on the lead, or "Someone"), never by a number.
The app has no project or builder screens, so reporting those is website
only for now.

**2026-12-04 — Account deletion built (screen 13).** Within the approved
screen: Delete account is a red-labelled row under Sign out, never a red fill
(iOS and Material mark a destructive action by its text colour). It opens the
system sheet, which first asks the server what blocks deletion: an undelivered
order or money owed shows why and offers no code, so nobody spends an SMS on a
refusal. Otherwise it lists what is erased, taken down and kept, then texts a
code to the account's own number, never one typed in. The wording is the
website's word for word (`accountDeletionCopy.ts` mirrors
`account-deletion-copy.ts`). New: a `destructive` Button variant, outlined
with a red label. Decided with the user: immediate, no grace period; orders
and ledgers kept anonymised for GST.

**2026-11-27 — Screen 11, Leads, shows enquiries.** Builders now receive
written enquiries about a project (web PR #127), and `GET
/v1/contact-reveals/received` returns them beside reveals with `kind` and
`message`. Within the approved screen, no new pattern: an enquiry row reads
"Sent an enquiry about …", carries a neutral "Enquiry" pill beside its status,
and on Leads previews the message in two lines; the sheet shows it in full
under "Their message". The Sell hub's Recent leads (screen 9) shows the pill
but no preview, because its rows do not open a sheet and the HIG asks not to
truncate text in a scrolling list unless the rest can be read in another view
([Typography](https://developer.apple.com/design/human-interface-guidelines/typography)).
Not yet seen with real data: needs a signed-in builder and the API.

**2026-11-21 — SwiftUI controls on iPhone start (IOS.md 3.0).** The app stays
React Native; on iPhone the system controls become SwiftUI through Expo UI
(`@expo/ui` ~57.0.26, in Expo Go, so no custom build is needed yet). See
docs/architecture/DECISIONS.md. First two controls:

- **Segmented control** (`Segmented.ios.tsx`): the system `Picker` with the
  segmented style at the large size, everywhere the app has one (Discover, My
  listings, Saved, the post wizard, the section switch). iOS 26 draws it as a
  glass capsule. Seen on the iOS 26.5 simulator on Discover; switching works.
  Labels use the system font, as every system control does.
- **⋯ menu on My listings** (`ActionMenu.ios.tsx`): a SwiftUI `Menu` that
  opens from the button, the listing's title as its heading, Delete in red.
  Delete still asks to confirm. Not yet seen: it needs sign-in and the API.
- **Android is unchanged:** the `.ios.tsx` files are picked on iPhone only.

**2026-11-21 — Screen 12, Saved, built (IOS.md 1.8).** Homes | Searches
switch (in the URL: `/saved?show=searches`). Homes is the shortlist, newest
saved first, with row cards; a sold or rented home stays greyed with Remove.
Searches: tap to run, bin to stop saving. Each has loading, empty (Browse
homes / Search homes), error and filled states; signed out asks to sign in.
Code-led decisions:

- **Undo names the home and stays until used.** "Removed 2 BHK apartment ·
  Undo", in a bar under the switch that stays while the list scrolls. It goes
  on Undo, the next removal or leaving the tab, never on a timer, so a
  screen-reader user can reach it (it is also announced). Apple's Undo page
  asks that people can predict what Undo does and see the result, so Undo
  scrolls to the top, where the home returns.
- **One Undo, not a history:** only the last removal can be undone. Apple
  recommends not limiting undo; one level covers removing by mistake.
- **The restored home returns at the top,** not where it was: Undo saves it
  again, and the list is newest saved first on the server.
- **The heart on Saved removes through the same path,** so it offers Undo too.
- **Material's snackbar rules not checked:** m3.material.io pages don't load
  outside a browser. The bar follows the Android board; check on Android.
- **Account still has the old saved-search list** until Account is rebuilt
  (1.9). Removed 2026-12-05.
- **Not seen with real data:** Saved needs sign-in and the API.

**2026-11-20 — Screens 9, 10 and 11, Sell, My listings and Leads, built
(IOS.md 1.7).** Sell is the hub from the board: Post a property (the one
orange button), two numbers, Recent leads with Call and See all, Your listings
with status, how many asked and a completeness nudge, and Manage. My listings
has the All · Live · Paused · Rented filter and the ⋯ menu (the system action
sheet on iPhone, an alert menu on Android); Delete is red, last and asks to
confirm. Leads has status chips and a sheet with Call, the four statuses and a
private note (500 max). Filters live in the URL
(`/sell/listings?filter=paused`, `/sell/leads?status=new`). Three requests in
parallel feed the hub (listings, leads, counts); none is made per row.
Code-led decisions:

- **"People asked this month" counts the received leads since the 1st.** The
  counts endpoint is all-time, so the month comes from the leads list. That
  list is the latest 50, so a month with 50 or more reads "50+".
- **No Edit in the ⋯ menu yet.** `PATCH /v1/listings/{id}` exists, but editing
  needs its own form (the wizard's fields, prefilled); a menu item that opens
  nothing fails App Review 2.1. It can be added without a contract change.
- **"Block this buyer"** sits at the foot of the lead sheet, below Save's
  error, so it is never the first thing a thumb lands on (2026-12-04).
- **"Rented" also holds sold homes:** the API has one state for both; the row
  says Rented or Sold from the listing's purpose, and the menu says Mark
  rented or Mark sold.
- **Paused listings don't open:** their page answers 404, so the row says
  "Hidden from buyers" instead. Live, sold and rented rows open the page buyers
  see.
- **Completeness uses the website's weights** (percent plus the first missing
  thing), copied into `myListings.ts` so both clients show the same number.
- **Your business stays on Sell,** under the listings: the old Sell screen was
  the only way in to post or see a business, and the board has no place for
  it. Each business shows Live or Not live yet; "List your business" opens the
  existing form.
- **The old "What you have listed" screen is gone;** My listings replaces it,
  and "Go to my listings" after posting opens it.
- **Not seen with real data:** these screens need sign-in and the API.

**2026-11-20 — Screen 8, Post property wizard, built (IOS.md 1.6).** Five
steps with the board's titles and leads, a progress bar, Back and Continue
pinned at the bottom; "I am" has no default and Continue stays off until it is
chosen. Tapping a photo opens Make cover photo / Remove (the system action
sheet), no long-press. Ends on "Your property is live" with View listing and Go
to my listings. Every field is one `POST /v1/listings` takes; the rules live
in `postDraft.ts` with tests. Code-led decisions:

- **State is asked for in step 2:** the API requires it; the board shows only
  City, Locality and Pincode.
- **No map pin yet:** latitude and longitude are optional; a draggable pin
  needs its own map screen. Buyers see only the area either way.
- **No "Floor, facing, parking, maintenance" extras step yet;** the API takes
  them, so they can be added without a contract change.
- **Kept from the old form:** furnished items for a furnished home, the
  description, and the agent code (commission is paid on review).
- **Not run signed in:** posting needs sign-in and the API. Try it before
  marking it done.

**2026-11-20 — Screen 7, Contact owner, built (IOS.md 1.5).** Under the price:
Contact owner with what it costs ("4 of your 5 free reveals left"). The sheet
says in bold, before the tap, that the owner gets the buyer's name and number;
then Show number or Not now. Revealed: "Number shown", the number (selectable),
reveals left, Call. None left: the reset date. Signed out: sign-in first, and
back. The number still exists only in the reveal response (project rule).
Code-led decisions:

- **No Copy number button:** the app has no clipboard module and adding
  `expo-clipboard` is a new dependency. The number is selectable, so long-press
  copies it. Ask before adding the module.
- **No See Premium yet:** Premium on iPhone is Apple in-app purchase (3.2, not
  built); a button with nothing behind it fails App Review 2.1. The none-left
  sheet shows the reset date and Not now.
- **"Ask a question instead"** stays off (`askEnabled`), as before.
- **The sheet is the full page sheet,** as every Sheet in the app; the board
  draws a shorter one. Detents come with Expo UI or a native sheet route.

**2026-11-20 — Screens 5 and 6, Property details and Gallery, built (IOS.md
1.4).** Details follows the board top to bottom; the photo opens All photos
(pushed, tab bar stays), and a photo opens the full-screen viewer (a modal,
black in both themes, swipe, pinch to zoom, Previous and Next, thumbnails).
Code-led decisions:

- **Buttons over the photo** (back, share, save) are light discs drawn in React
  Native; system glass buttons come with Expo UI (IOS.md 3.0).
- **"Ask a question" is not rendered:** it is behind `askEnabled`, off at
  launch, and no messaging API exists yet. No flag code until there is.
- **One Contact owner, under the price.** The owner card at the bottom shows
  who posted it without a second button, so there is one contact flow.
- **"Report or block"** is a quiet link under the owner card, hidden on your
  own listing (2026-12-04).
- **Gallery is not grouped by room:** photos carry no room name in the API.
  It shows one large photo then a pair, repeating. Add rooms when the upload
  records them.
- **Share** sends the website's link for the home when the site address is
  set (`EXPO_PUBLIC_ASSET_BASE_URL`), else the title and listing code.
- **Similar homes** use the row card and appear only when the API returns some.
- **Not seen with real data:** the simulator has no API, so only the error
  state was checked (it keeps Back and the tab bar).

**2026-11-20 — Screen 4, Listing cards, built (IOS.md 1.3).** Full card (in
Search now), row card (for Saved, 1.8, and Similar, 1.4) and the small card
from Home, all on shared helpers (`cardHeadline`, `cardMeta`, `pricePerSqft`,
`photoBadge`). Save is real: the heart uses `/v1/listings/shortlist`, shows at
once and rolls back if the server refuses; signed out it opens sign-in and
comes back. Code-led decisions:

- **Small card stays 248 pt with a 150 pt photo,** as on the approved Home
  board; the cards board draws it at 160 pt. The two boards disagree; Home is
  the screen people see. Fix the cards board to match.
- **Areas read "sq.ft"**, the shared `formatArea` used across the app and
  website, not the board's "sq ft".
- **No full card for new projects yet:** Search has no project results.
- **A sold or rented saved home** is greyed with "Sold" or "Rented out" on the
  photo and "No longer available" in words; it can't be opened, so it offers
  Remove instead of the heart.
- **Not seen with real data:** without a running API the simulator shows no
  cards. Check with data before marking the screen built.

**2026-11-20 — Screens 2 and 3, Discover and Search, built (IOS.md 1.2).**
Code-led decisions:

- **Search state lives in the route** (`/properties?purpose=…&types=…&bhk=…`),
  every filter lossless, so Back and a shared link restore it. A saved search
  still arrives as its website URL and is read once into these parameters.
- **Fixed: a PG saved search opened in the app as a sale search.** The app
  now knows the website's PG and Commercial tabs, both ways.
- **New filters the API already had:** PG who-it's-for and meals, and
  photos-only. "Verified owners only" on the board is "Verified sellers only",
  the existing filter (owners and agents the team checked); "Posted by owners"
  stays as its own switch.
- **Budgets are the website's bands**, not the board's sample ones, so a saved
  search means the same range on both. Min and max pickers are not built.
- **Discover's tiles use the product's types:** "Villa or independent house" is
  one type, so one tile; PG tiles are who it's for and meals (co-living has no
  field). Commercial land has no type; Hospitality takes its tile.
- **No Projects chip on Search,** and **no map button** on either screen: there
  is no project search screen yet, and a results map needs clustering.
- **Result cards are the existing ones** until 1.3 rebuilds the card family.
- **Segmented labels stay on one line** and shrink to fit, as the system
  control does ("Commercial" broke mid-word).

**2026-11-20 — Screen 1, Home, built (IOS.md 1.1).** Matches the board, with
these code-led decisions:

- **City from the API, not written in.** The place line opens a city picker
  fed by `/v1/listings/places` (busiest first), and Home defaults to the
  busiest city, so "New in Dharwad" names whichever city leads. The choice and
  the deal chip live in the URL (`/?city=…&deal=…`). Localities come with
  Discover (1.2), so the line shows the city alone, not "Vidyanagar, Dharwad".
  With no city listed yet it reads "near you" and covers every city.
- **No bell yet.** The notifications inbox has no API (2.3); a bell that opens
  nothing fails App Review 2.1. It returns with screen 20. *(Done 2026-12-06.)*
- **Projects chip kept** (the user's choice): it shows the newest projects from
  `/v1/projects/search`. Project cards open the project's page on the website
  (`/properties/projects/<code>`, 2026-12-18); there is no See all until project
  screens exist.
- **Deals map to the website's searches:** Buy = sale, Rent = rent, PG = rent
  + PG type, Commercial = sale + the commercial types. Typed search with
  Projects selected searches homes for sale, since there is no project search
  screen.
- **Large text:** the headline grows to 1.7x at most, as iOS limits its own
  Large Title (34 to 58 pt); everything else grows fully. The tiles stack to one
  column from 1.35x. Checked at the largest accessibility size on iOS 26.5:
  nothing clips. (Changing the size while the app is open leaves some text
  unmeasured until the next launch; a React Native limit, not this screen.)
- **Errors in plain words:** "Check your connection, then try again."

**2026-11-19 — Foundations built (IOS.md 0.1–0.5).** Code-led decisions:

- **Theme reconciled: the design wins.** `theme.ts` now uses `#FF5A00` with
  `#001722` text on a white ground; `#BD4000` with white text and the cream
  page are gone. Every white label on the orange fill became `onAction`, and
  orange used as text became `actionText` (`#B83D00`, dark `#FF8A4C`), because
  white on `#FF5A00` is 3.1:1. Two values the design did not give were chosen
  and checked: pressed orange `#E65000` (4.8:1 with `#001722`) and the dark
  error/warning/badge pairs. Android outlines `#83949C` / `#61798A`.
- **Dark palette is in code, the app stays light for now.** Existing screens
  read the light palette at import time and can't follow the system setting.
  Shared components and navigation read `useColors()`. `app.json` switches to
  `automatic` once every screen has moved over (sections 1 and 3), so the app
  is never half dark.
- **Native tabs can switch tab sets: no fallback needed.** Proved on an iPhone
  17 Pro simulator (iOS 26.5, Expo Go, SDK 57): each section is its own
  `NativeTabs` navigator in the root stack, and switching swaps the whole
  system tab bar (Liquid Glass) — Properties ↔ Materials ↔ Services. Swapping
  tabs inside one bar was rejected: hiding a native tab remounts the bar and
  loses state. Properties is the root; Materials and Services open over it with
  a fade, so Back returns to Properties and history never stacks sections.
- **Every tab is its own stack**, so details keep their tab bar and tab
  (screen 5). Property details (`/properties/[code]`) and Account are Expo
  Router shared routes; the copy in the tab you are in is used.
  `/material/[code]`, `/shop/[id]` and `/services/[code]` live in their section's
  Home tab alone, since a shared route can resolve into a hidden tab.
- **Sell icon is `tag`.** `house.badge.plus` is not an SF Symbol. Android
  keeps `add_home`.
- **Selected tab:** ink label, icon in orange text `#B83D00` rather than the
  fill orange, which is under 3:1 on the glass.
- **Modals:** sign-in, checkout, the post wizard and the business form are
  full-screen modals with Close top left. Sign-in reached by a redirect is the
  only screen left, so Close goes Home there. The photo viewer gets the same
  presentation when the gallery is built (1.4).
- **The section switch is React Native for now.** The system segmented control
  needs Expo UI (`@expo/ui`), a new dependency (IOS.md 3.0).
- **Interim tab screens.** Categories, Services Search and Interests point to
  the existing lists until ANDROID.md 3.1 and 3.5 build them; Saved shows saved
  searches until 1.8 adds saved homes. None may ship as is (App Review 2.1), so
  the first three tabs are hidden (`UNBUILT_TABS`, 2026-12-16).

**2026-11-19 — Logos from `LoGo/` chosen.** In-app header (Home, all four
boards): `buy-n-build-app-icon-1024.png`, the orange tile with the white bnb
mark. It reads on the photo hero in light and dark. Also the iOS and Android
launcher icon. Live Activity and any spot that needs a mark without a
container: `buy-n-build-monogram.png` (closes that open item). Splash or
onboarding on light: `buy-n-build-primary-signature.png`; on orange:
`buy-n-build-reverse-logo.png`. Not for dark screens: compact lockup, header
logo, monochrome logo and primary signature. Their "BUY N BUILD" text is dark
and disappears on the navy ground, so they need a light-text variant before
dark use. The favicon files are for the website.

**2026-11-19 — Audit correction pass.** All 30 findings now have a status in
[DESIGN-AUDIT.md](DESIGN-AUDIT.md). Design changes: tappable elements use
minimum heights (Dynamic Type); "Ask a question" is behind a launch flag that
is off by default; "Block this buyer" added to Leads, and "Report or block" on
listings and businesses. Native specs added for Liquid Glass (system tab bar,
navigation bar, glass buttons on photos only), text styles, icons and the
screen-reader test plan. Store blockers are unchanged: account deletion API
and iPhone IAP.

**2026-11-19 — Pre-release design audit.** Full report in
[DESIGN-AUDIT.md](DESIGN-AUDIT.md): 24 designs (96 boards), 30 issues. Fixed in
the designs: every iPhone hit region is now at least 44 pt (HIG Buttons) and
every Android touch target 48 dp; Android outlines changed to #83949C (light)
and #61798A (dark) to pass 3:1 (WCAG 1.4.11); the post-wizard photo options
open on tap instead of a hidden long-press. Still open: account deletion and
iPhone IAP (store blockers), real Liquid Glass via system components, Dynamic
Type in the build, blocking users (App Review 1.2), and legal review of brand
names and photo rights in sample content.

**2026-11-19 — Bottom tabs now change with the section (reverses the fixed
bar).** The user asked again for section-based tabs and chose them knowing
they go against Apple's and Google's advice to keep tab bar destinations the
same everywhere (advice, not a store rule; it does not risk rejection).
Properties: Home · Search · Sell · Saved · Account. Materials: Home ·
Categories · Cart · Orders · Account (the cart count sits on the Cart tab, not
in the header). Services: Home · Search · Interests · Account. Changing
section: the three tiles on the Properties Home (Properties is marked current),
and a Properties | Materials | Services switch at the top of the Materials and
Services homes. Product details and Orders use the Materials tabs; the pro
profile uses the Services tabs; checkout stays a modal with no bar. Tablet
follows the same sets. Account is the same screen in every section.

**2026-11-19 — Desktop skipped; tablet approved.** Desktop is the existing
website (`apps/web`), which keeps its own design system
(`docs/engineering/DESIGN_SYSTEM.md`). The user chose not to redesign it, so the
app design work ends with phone and tablet. The tablet split view is approved.

**2026-11-19 — Tablet: Search as a split view, drawn.** The tablet pattern,
shown on Search: results on the left, the chosen home on the right, so nobody
goes back and forth. iPad: the same five tabs float at the top (the iPadOS tab
bar position) instead of the bottom. Android tablet: a Material navigation
rail on the left with the same five destinations. The detail pane is the phone
details screen laid out wider (photo, then facts beside the Contact owner
card). Same tokens, type and rules as phone. Plan for the rest: Saved, Leads
and Orders use the same list-and-detail split; other screens centre the phone
layout at a readable width. Boards: iPad 1194×834, Android tablet 1280×800,
light and dark.

**2026-11-19 — Delivery Live Activity, approved.**

**2026-11-19 — Delivery Live Activity redrawn on the v2 page.** Uses the API's
statuses after payment (confirmed, on the way = dispatched, delivered).
iPhone: compact view in two pieces either side of the camera (truck left,
status right), minimal view in the small circle, expanded view on long-press,
and a Lock Screen card with a three-step bar; a truck glyph, not the app icon
in a container. Nothing sensitive: no address and no delivery code on the
Lock Screen or in the island; the code stays in the app. Ends at delivery,
well under Apple's 8-hour limit. Built in SwiftUI (WidgetKit) and needs push
updates, which don't exist yet. Android: an ongoing notification with
progress, a status-bar chip and Track order; Android 16 Live Updates styling
is unverified. Awaiting approval.

**2026-11-19 — Screen 22, Empty, loading and error states, approved.** All 22
phone screens are approved.

**2026-11-19 — Screen 22, Empty, loading and error states, drawn.** Shown on
search results; the same patterns apply to every list (project rule: loading,
empty, error, populated). Loading is a skeleton shaped like the real cards, no
spinner; it pulses only when Reduce Motion is off, and screen readers hear
"Loading homes". Empty says why (the filters) and what to do next (Save this
search, Clear filters), never a blank page. Error uses plain words, keeps the
filters and offers Try again. Offline says what still works (Saved, Orders).
The tab bar stays in every state. Awaiting approval. This is the last phone
screen in the brief; tablet and desktop come next.

**2026-11-19 — Screen 21, Mobile OTP sign-in, approved.**

**2026-11-19 — Screen 21, Mobile OTP sign-in, drawn.** Shown only when an
action needs an account (contact an owner, check out, save); browsing never
does, and Close keeps the user browsing (App Review 5.1.1(v)). One flow for new
and returning users: mobile number (+91), a 6-digit code, no password, with
Terms and Privacy linked before sending. The code fills itself in (iPhone
one-time-code autofill, Android SMS autofill). Rate limits come from the API:
codes left before a pause, and the wait time when locked ("Too many tries").
After verifying, it returns the user to what they were doing. The session
token goes in the Keychain/Keystore (project rule). Awaiting approval.

**2026-11-19 — Screen 20, Notifications, approved.**

**2026-11-19 — Screen 20, Notifications, drawn.** Opens from the bell on Home.
Today and Earlier, unread dot and bold title, tap to mark read, Mark all read.
Every row is a kind the backend already creates (`NotificationKind`: order
dispatched and delivered, contact revealed, saved-search match, listing
approved, support replied). Lock-screen safe: the backend strips phone numbers
from every notification, and the delivery code is never in one. A card asks
for push permission in context, with the reason first, then the system prompt
(iOS; Android 13 and later needs the same runtime permission). **Gap:** the
inbox is stored on the server but no endpoint serves it yet (no
`GET /v1/notifications` or mark-read). Awaiting approval.

**2026-11-19 — Screen 19, Orders and delivery tracking, approved.**

**2026-11-19 — Screen 19, Orders and delivery tracking, drawn.** Opens from
Track orders after paying, or Account › Orders (Account stays selected).
Tracking shows the API's statuses (placed, confirmed, dispatched shown as "Out
for delivery", delivered; cancelled in the list), the slot and seller, and the
**6-digit delivery code**. It appears only once the goods are on the way and
only on the buyer's own order. It is shown in the app, not by SMS, because DLT
approval is pending. If nobody is home, the driver leaves the order as asked
and takes a photo. Then items, the amount paid and Get help (support tickets).
The order list shows one order per seller with status pills. On iPhone it
mentions the delivery Live Activity; that design was on the Round 1 page,
which was removed from the canvas, so it needs redrawing (see Open).
Awaiting approval.

**2026-11-19 — Screen 18, Service provider profile, approved.**

**2026-11-19 — Screen 18, Service provider profile, drawn.** Photo, Verified,
name, category and locality, rating (only once rated), stats (years, jobs
done, people interested this month) and About. "What do you need?" picks a
service and an area (the interest call needs both), then **I'm interested**:
free and anonymous, because the API gives the business only counts, services
and areas. The screen says the buyer's name and number are not shared. Talking
to them is a separate choice: **Show number** uses a free reveal and shares the
buyer's details (the screen 7 flow, for a provider). No prices, no booking.
Report this business at the end. Awaiting approval.

**2026-11-19 — Screen 17, Home services discovery, approved.**

**2026-11-19 — Screen 17, Home services discovery, drawn.** Opens from the
Services tile on Home (Home stays selected). Location, search, the product's
service categories, then "Pros near you" with Verified only and 4 stars and up
filters. Rows use only `PublicProvider` fields: name, category, locality,
Verified, a rating only once rated, years of experience, jobs done, and people
interested in the last 30 days (hidden at zero). No prices and no booking:
the API's interest needs a chosen service, so "I'm interested" lives on the
profile (screen 18). A pro with no photo gets initials. Awaiting approval.

**2026-11-19 — Screen 16, Cart and checkout, approved.**

**2026-11-19 — Screen 16, Cart and checkout, drawn.** A full-screen modal
from the cart icon, so Pay can be pinned at the bottom without stacking on the
tab bar. Items are grouped by seller: the API makes one order per seller
because delivery is priced per seller, and the screen says so ("this becomes 2
orders"). Deliver to, a delivery slot, Pay online through Razorpay (physical
goods, allowed on iPhone under App Review 3.1.3(e)), and a summary of items,
GST, delivery and total. The app sends only items and quantities; every amount
comes from the server. Pay on delivery appears only while online payment is
not set up (the payment endpoint returns 409). After paying it waits on
"Confirming your payment" until the server has verified Razorpay, then shows
the order codes with Track orders. Awaiting approval.

**2026-11-19 — Screen 15, Material product details, approved.**

**2026-11-19 — Screen 15, Material product details, drawn.** One product,
several sellers (the API's product + offers): the chosen seller sets price,
delivery time and minimum, and "Other sellers near you" lets the buyer switch.
Price shows per unit **plus GST**, because GST is added on top (as the website's
pricing does); the total line is an estimate and the server sets the final
amount. Quantity starts at the seller's minimum and can't go below it. Add to
cart sits under the price, so the tab bar is untouched. MRP only when set;
rating only once rated. Specifications and a ratings summary follow.
Awaiting approval.

**2026-11-19 — Screen 14, Materials marketplace, approved.** The canvas is
private again; the Round 1 page was removed on the canvas itself.

**2026-11-19 — Screen 14, Materials marketplace, drawn.** Opens from the
Materials tile on Home (Home stays selected; the cart is a header icon with a
count). The delivery pincode is at the top because the API prices per pincode.
Search, then the eight real catalogue categories, then a two-column product
grid using only `Sku` fields: brand, name, price per unit, MRP only when the
seller set one, a rating only once someone has rated it (never zero stars), QR
verified, the seller's delivery time and minimum order. Add steps by the
seller's minimum and updates the cart count. Two edge states: no photo yet,
and "Price on request" when no seller near the pincode stocks it (enquiry-only
products sort last, as the API does). No invented discounts, no 10-minute
delivery. Awaiting approval.

**2026-11-19 — Screen 13, Account, approved.**

**2026-11-19 — Screen 13, Profile and settings (Account tab), drawn.** Profile
(name, own number, Edit profile), a Premium card (on iPhone "Paid through the
App Store", App Review 3.1.1), then grouped rows for things the product has:
Orders, Revealed contacts (free reveals left), Service interests; Refer and
earn, Become an agent, Sell building materials; Appearance, Notifications
(opens the phone's settings: there is no in-app preferences API), Help and
support; Terms and Privacy. Sign out, then **Delete account** in red: a sheet
says what is deleted and that it can't be undone, then an OTP confirms it. The
delete API does not exist yet, so this is still the store blocker (App Review
5.1.1). iPhone grouped lists, Android flat list. Awaiting approval.

**2026-11-19 — Screen 12, Saved, approved.** The canvas is now link-shared; the
user said to keep publishing to it.

**2026-11-19 — Screen 12, Saved, drawn.** The Saved tab, two parts. Homes:
the shortlist (`/v1/listings/shortlist`, newest first, up to 200, the same on
the website); a saved home that was sold or rented stays, greyed and marked No
longer available, because the API keeps it so the buyer sees what happened.
Removing one shows Undo; removing all shows the empty state (Browse homes).
Searches: saved searches with in-app alerts, at most one a day each, up to 10;
tap to run, bin to stop saving. iPhone segmented control, Android Material tabs.
Awaiting approval.

**2026-11-19 — Screen 11, Leads, approved.**

**2026-11-19 — Screen 11, Leads, drawn.** Pushed from See all on Sell. Buyers
who revealed the owner's number, newest first (`GET /v1/contact-reveals/received`,
latest 50); each agreed to share their name and number, so the number and Call
are shown. A buyer may have given no name ("Name not given"). Tapping a lead
opens a sheet: Call, the status the API defines (New, Called, Visit planned,
Closed) and a private note (max 500); the buyer never sees either
(`PATCH /v1/contact-reveals/received/{id}`). Filter chips by status.
Awaiting approval.

**2026-11-19 — Screen 10, My listings, approved.**

**2026-11-19 — Screen 10, My listings, drawn.** Pushed from Manage on Sell
(Sell tab stays selected). Filter All · Live · Paused · Rented (iPhone
segmented control, Android filter chips). Each row: status, price, how many
asked, and how complete it is (from the API's `completeness`). The ⋯ button
opens only actions the API has: Edit; Pause or Resume (the listing leaves
search and its page answers 404); Mark rented/sold or Put back on the market
(availability); Delete, which is permanent, so it is red, last, and asks to
confirm. iPhone: action sheet with Cancel. Android: bottom-sheet menu.
Awaiting approval.

**2026-11-19 — Screen 9, Seller dashboard, approved.**

**2026-11-19 — Screen 9, Seller dashboard (Sell tab), drawn.** A place, not an
action: Post a property (opens screen 8) at the top, then two numbers the API
really has (people who asked for your number this month, from reveal counts;
listings live). No view counts: the product does not record views. Recent
leads with Call (those buyers agreed to share their number when they revealed
the owner's) and See all (screen 11). Your listings with status (Live; Paused =
hidden from buyers), how many asked, and a completeness nudge from the API's
`completeness` field; Manage opens screen 10. Taller frames show the whole
scroll. Awaiting approval.

**2026-11-19 — Screen 8, Post property wizard, approved.**

**2026-11-19 — Screen 8, Post property wizard, drawn.** Opens from Sell as a
full-screen modal (covers the tab bar; Close top left, one main button pinned
at the bottom, a five-part progress bar). Same five steps, titles and leads as
the website's post page: What are you listing · Where is it · Property profile
· Photos and a title · Amenities and rules. Every field is one
`POST /v1/listings` accepts (deposit, preferred tenants, non-veg and pets
allowed included). "I am" is required with no default, because the API treats
who may list a property as a legal question; Continue stays off until it is
picked. The map pin is for the poster only. Up to 20 photos, first is the
cover, tap a photo for its options (no long-press or drag-only control; changed by the audit). Finishes on "Your property is
live": live on submit, reviewed afterwards, photos finish uploading in the
background. Awaiting approval.

**2026-11-19 — Screen 7, Contact owner, approved.**

**2026-11-19 — "Ask a question" kept as a planned feature.** The user chose to
keep it although listings have no messaging API yet. Screen 7 gains an Ask
state (reached from "Ask a question instead"): free, uses no reveal, the
buyer's number is not shared, quick questions plus a labelled text box, and the
owner replies in the app. Marked PLANNED on the canvas; it needs a listing
enquiry/messaging API before it can be built. Screen 7 awaiting approval.

**2026-11-19 — Screen 7, Contact owner, drawn.** A sheet over the listing,
the same flow as the website (`POST /v1/contact-reveals`): the number is not in
the app until that call returns it. Before the tap it says, in bold, that the
owner gets the buyer's name and number (the API's consent rule), and how many
free reveals are left. Revealed: the number, Call and Copy, reveals left, and
where to find it again (Account › Revealed contacts). None left: reset date and
See Premium; on iPhone Premium is an in-app purchase (App Review 3.1.1).
Signed out: OTP sign-in (screen 21) first. Found while drawing: **the product
has no in-app enquiry or messaging for listings**, so screen 5's "Ask a
question" has nothing behind it.

**2026-11-19 — Screen 6, Image gallery, approved.**

**2026-11-19 — Screen 6, Image gallery, drawn.** Opens from the details photo.
Two parts: an All photos page grouped by room (jump chips, first photo large,
then pairs), themed light and dark, with the tab bar still showing; and a
full-screen viewer, black in both themes so photos read true. The viewer is a
modal, so it covers the tab bar: Apple's HIG Tab bars names a modal as the one
exception to keeping it visible
(<https://developer.apple.com/design/human-interface-guidelines/tab-bars>).
Viewer: count and room name, share, previous/next buttons (for VoiceOver,
TalkBack and one hand; swipe and pinch-to-zoom in the build) and a thumbnail
strip. iPhone: Close top left, count centred. Android: back arrow, top app bar.
Room names come from the owner's upload. Awaiting approval.

**2026-11-19 — Screen 5, Property details, approved.**

**2026-11-19 — Screen 5, Property details, drawn.** Full-scroll page: photo
(opens the gallery), Verified owner and deal badges, price, deposit and
maintenance, title, who posted and when. **Contact owner** and **Ask a question**
sit right under the price, with the free reveals left; the tab bar stays
visible (Apple: don't hide it), so no action bar is stacked on top of it. Then
key facts, about, amenities, house rules, an approximate-area map (the exact
pin is only for the poster, existing rule), the owner card with a second
Contact owner, similar homes (row cards) and Report this listing. The number
is never on this screen; Contact owner opens screen 7. Awaiting approval.

**2026-11-19 — Screen 4, Property listing cards, approved.** One card family: full
card (search results), row card (Saved, Similar), small card (Home carousels).
Variants follow real listing data: sale, rent, PG (who it is for, sharing,
meals), new project (RERA, possession, price range), plot. Badges only for what
the product verifies: Verified owner, Verified agent, RERA registered; no
ratings, no paid "Premium" tag. States: saved (filled heart), no longer
available (a saved home the owner marked rented or sold, greyed with a text
label, never colour alone), no photos yet, loading skeleton. Paused listings are
not shown to buyers, so no buyer card has a paused state.

**2026-11-19 — Screen 3, Search and filters, approved.** Results under the Search tab:
deal chips, quick filters, "Filters · 3", result count with sort, large photo
cards (verified badge, save heart, photo count, no ratings). Filters open in a
sheet: rent range, bedrooms, type, furnishing, verified-only and photos-only
switches, "Show N homes".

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

**2026-12-18 — Application state on the Sell tab; documents on the review step.**
An agent or builder sees their application (reference, status pill, the website's
wording, the reviewer's note as written) as a card above the stats, so the existing
Card/StatusPill pattern is reused and nothing new is introduced. The form itself stays
on the website; steps that need it open it in the browser. "Owner" is refused before
the first save for any account that has an application, in any status, because the API
does (PROFESSIONAL_CANNOT_POST_AS_OWNER), and also for a session role of agent.
An approved application offers "Open your agent dashboard", as the website does. Verification documents sit on the review
step of any saved draft (the website only offers them later, from My listings, so this
is earlier than the site, not a copy of it): a bordered card per kind
(proof of ownership, authorisation letter) listing what is on file, with Add or Replace
and, after a failure, Try that file again. Photos and scans only (no PDF picker is
installed), no preview or link (private), no Remove (the API has none), and "Uploading"
is a word, not a bar (fetch reports no upload progress). A full storage quota says so
in plain words everywhere a photo, video or document is sent.

**2026-12-18 — Listing page: visits and papers, floor plans, unavailable stub.** The property page gains an "Ownership verified" line (only when the API says `isVerified`, with what was checked), a "Visits and papers" section of fact tiles (visit days and times, documents the poster says they hold, khata, RERA approved layout, each credited to the poster as the website does), and a "Floor plans" strip kept apart from photos. A plan opens the existing full-screen viewer with `plans=1`; no new viewer. A listing that answers 404 is checked against the "no longer available" stub: paused or expired shows the stub's words with a Search action, anything else keeps the old "no longer listed" answer. Saved keeps homes that dropped out as "Paused" or "No longer listed" rows after the live ones, with Remove. A video that cannot play (a removed one answers 404) shows a one-line note. Voice-over stays website-only.

**2026-12-18 — Refusals and empty filters say only what is true.** A server
refusal pinned to an answer shows on its own step only. A video the API will
never accept (storage full, too large) shows the reason and no Try again. A
filtered My listings view with more pages to load says "none in the ones shown
so far", not "none". The owner edit note says "usually stays live", since a
registered agent or builder's edit can still go back to review.

**2026-12-19 — Premium on Android: Google Play Billing is required; Cashfree only alongside it, in India.** Read on Google's pages: Payments policy (support.google.com/googleplay/android-developer/answer/9858738), the user choice billing pilot page (.../12570971) and "Changes to Google Play's billing requirements for developers serving users in India" (.../13306652). In-app purchases of access to in-app features, subscriptions included, must use Play's billing system, and an app may not lead people to another payment method (buttons, links, webviews, messaging, sign-up flows). So Premium cannot be sold on Android through Cashfree alone, and cannot link out to the web checkout. Exception for India: any developer may offer an alternative billing system **alongside** Play's, after enrolling in Play Console, certifying PCI DSS, integrating Google's alternative billing APIs, reporting each authorised transaction within 24 hours and paying an adjusted service fee (4% lower). Not read: the India FAQ answers on fee amounts, price parity and promotion, and the API guide. Physical goods (materials) are unaffected. Options for Premium on Android: Play Billing only, Cashfree beside Play Billing under the India programme, or no purchase in the app (state only). Not chosen yet.

---

## 2026-12-19 — Premium purchase flow (plain screen, built dark)

- **What:** StoreKit 2 on iPhone and Play Billing on Android through `expo-iap` (one package, MIT). `features/premium/`: `purchaseFlow.ts` (the rules, tested without the store), `store.ts` (the only file that imports the library), `PremiumPurchaseProvider.tsx`, and a plain `premium.tsx` in Account built from existing parts, to be replaced by the Google Pro design.
- **Rules:** the account id goes to the store as `appAccountToken` (iOS, must be a UUID) and `obfuscatedAccountId` (Android); the server asks the store and believes nothing from the phone; a purchase is finished with the store only after the server says yes, so a failed check is retried at the next launch. Restore purchases is on the screen. The price shown is the store's, never the web price. Nothing links out to pay.
- **Dark:** the Account row shows only while Premium is on sale or the account already pays; the store is not even connected otherwise. Needs `EXPO_PUBLIC_IAP_PRODUCT_VIEWER` and `EXPO_PUBLIC_IAP_PRODUCT_OWNER` (the store product ids).
- **UNVERIFIED:** Expo SDK 57 Kotlin and iOS deployment-target settings for expo-iap (its docs validate SDK 58); Android `finishTransaction` after the server already acknowledged; Apple Schedule 2 and Play subscription disclosure wording; the Play offer chosen (first base plan); anything on a real device. A development build and a sandbox purchase are the next check.


---

## 2026-12-29 — Sign out of other devices, on Account

A text link under Sign out, 48 high, asks in a `ConfirmSheet`: "Use this if you lost a phone or signed in on a shared computer. You stay signed in on this phone." The sheet shows busy and why it failed; done, a line under the link says "Signed out of your other devices." and is spoken. The server also forgets every phone's alerts, so this phone sends its token again when alerts are on.

---

## 2026-12-30 — Forms say what is wrong, keep what was typed, and say why a button is off

- **Errors:** About you, the requirement, business and finished-job forms show the message under its field and keep it by the button. It goes when that field is edited, and is spoken.
- **Leaving:** the business and finished-job forms ask "Discard your changes?". A new business listing is also kept on the phone until it is sent, so closing the app does not lose it; Discard and sign-out clear it.
- **Buttons that are off:** one muted line says why, at the pincode Show buttons, Delete my account and Save on Edit profile.

## 2026-12-30 — Large text on Edit profile and Delete my account

- When text is large for the screen (`isCramped`), the phone number row on Edit profile wraps, and the buttons of the Delete my account sheet scroll with its content instead of staying pinned. At normal sizes both look as before.
- On Android the app keeps running when the phone's text size changes (`plugins/text-size.js`), so choosing a photo still works afterwards. Changing the display size still restarts the screen. Each page is drawn afresh at the new size: see "Close stays in view" at the top of the Decision log.

---

## 2026-12-30 — Undo for a removed saved search

Removing a search on Saved shows the same `UndoBar` as a removed home, under the switch: "Removed <search>". The row leaves at once, the count on the switch leaves it out too, and the removal is sent on the next removal, on leaving the list or when the app goes to the background (as for unblocking). No timer.

## 2027-01-01 — Undo on your list goes when the page is left

The bar stayed after going to another tab and back, over "Ask shops for a price". It now goes on leaving the page, as on Saved. Still no timer.

## 2027-01-01 — One title bar on checkout

On iPhone, checkout showed the phone's own bar ("Checkout", with Close) above ours ("Where and when?", with Back), and the page restarted as it opened. It now has only ours, like every other full-screen page. Ordering is off in released builds, so nobody met this.

The page also moves up for the iPhone keyboard now, so the name and mobile number boxes stay in view while typing.

## 2027-01-02 — Filters stand clear of the iPhone keyboard

With the keyboard open on "Area or landmark", "Show homes" sat behind it. The page now stops where the keyboard starts, so the button rides on it and the filters scroll above, as Android already did.

## 2027-01-02 — Two lists that opened on nothing

- **Projects, "Browse by builder":** the heading stood over a blank while loading, after a failure or with no builders. It now shows the skeleton, "Couldn’t load builders." with Try again, or "No builders listed in <city> yet."
- **Responses to a requirement:** the loading line is now the row skeleton, and "No responses to show." when every answer is from someone since blocked.

## 2027-01-02 — What eight testers stumbled on

Search

- Submitted words that name a deal ("rent", "rental", "for sale", "buy") move the search to that deal and keep place, words and sort. Words naming both, or neither, keep the picked deal, and tapping a chip never re-reads them. Commercial switches between To buy and For rent and clears only the budget. In PG, "rent" stays and "buy" leaves for Buy.
- An empty Buy or Rent search offers "See N for rent" (or for sale) first when the same words find homes there.
- Services: the chosen trade chip comes first and the row scrolls back to its start, without being rebuilt, so a screen reader keeps its place. Kinds named by the words show even with a trade chosen.

Large text

- Past `stackFromScale`, these stack instead of sharing a line: the Home featured card (below the arch, Visit under the words), "Report or block" under its question, a shop's price under its name, a fact's value under its label, and the You header.
- Widths that words ask for (note cards, shop names, round business cards up to twice) grow with the text, so things drop under before they are squeezed.
- The opening tagline wraps inside the page edges. Your own number keeps its halves whole in the You header and the sign-out sentence.

Contact

- Every contact sheet pins Sign in with Not now, then Call, in its footer.
- A number opened before is offered as "Show number". On a property page it does not repeat the name when the poster's card follows, and the SMS button reads "Send an SMS".

Typing

- iPhone: when the keyboard moves a page that runs under the clock, it lands past the point where the clock cover shows. A field that grows while typed in is followed; one only opened shows from its top.
- About you moves the cursor to the field a problem names. List your business starts City and Pincode from the account, and waits at most three seconds for it.

Words

- Posting: rent up to ₹1 crore a month, asking price up to ₹1,000 crore, no emoji in the area.
- "Up to 10,00,000" under a quantity at its limit. "More than the home’s price." under a down payment above it.
- "What you sent" on a requirement shows the message as the buyer gets it.
- Options shown as chips are headed by the option alone; size tiles still name the chosen size, because their chosen colour is faint.
- After Mark called, Undo stays until it is used, dismissed, replaced, or the page is left.

## 2027-01-02 — What twelve more testers stumbled on

Large text

- **Stacking rule:** in a wrapping row, an only child that can both grow and shrink starts at no width, so the row never wraps. Past `stackFromScale` use a plain column that does not wrap, without the child's `flexBasis`. Done for Home's big card, Compare shops, shop cards, sent enquiries, a trade's first business and trade pictures.
- The quantity box on Your list grows with the text; its digits stop at 2.5 times, so 10,00,000 fits on a 375-wide phone.
- Its height grows too: Android cuts the tops off digits in a box that is too low. Builder cards widen with the text, up to the page's width.

Errors where they can be seen

- Enquiry, message and ask-shops sheets pin the reason above Send. Message sheets with cramped text keep it under the field and scroll to it, so Send stays in sight.
- Try again on a contact sheet clears the last error and never reveals a number by itself.
- When the check for your own listing fails, the home page offers Try again instead of contact, and the photo viewers show no Contact.

Contact

- Contact in the photo and floor plan viewers opens the sheet on a number already revealed.
- With one left: "This uses your last free reveal this month."
- A builder's own project shows "Your project", with no reveal, question or report.
- Blocked people: a listing's poster is named by the short name its page shows. An old label that starts with a digit gets a people icon.

Searching and forms

- Filters: the count follows the Area box 300 ms after typing and hides while it is older than the words. Show homes never waits for it.
- Services: every tap on the search bar opens Search at its top with the keyboard. "See all" does not.
- A requirement asks for bedrooms only for homes, and for furnishing unless it is only for land. City starts from the chosen city, then the account's.
- Your list: Remove takes taps on its own words only. Number pads have Done on iPhone.
- A detail drops its label when the value already says it: "43 Grade", not "Grade: 43 Grade".
- You: signed in and signed out are separate pages, each opening at its top.
