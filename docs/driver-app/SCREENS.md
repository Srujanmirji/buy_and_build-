# Driver screens

Two screens. Resist adding a third.

The user is standing outdoors, on a phone, in sunlight, possibly holding something.
Every design decision below follows from that and not from what looks good on a
desktop monitor.

---

## Design direction

**Do not invent a palette.** Match the app's existing screens — read
`apps/mobile/src/app/order/[code].tsx` and reuse what is there. The web design system in
`docs/engineering/DESIGN_SYSTEM.md` is the same brand and worth reading for intent (off-white `#F9F9F9`
ground, navy `#092634` text and structure, blue `#004E72` interaction, orange `#FF6E42`
for the primary action only), but the app is the source of truth for how those land in
`StyleSheet`.

What changes for this surface is not the colours but the **scale**. The marketplace is
a browsing interface; this is a working tool.

- **Type is bigger.** Addresses and the delivery code are the content. Body text no
  smaller than 16px, the delivery code much larger than that.
- **Targets are bigger.** 44px minimum, and the primary action on each screen is a
  full-width button, not a link in a row of links.
- **One action per screen.** At any moment there is exactly one obvious thing to do:
  take this job, or complete this delivery. Everything else is quieter.
- **Contrast is not decorative here.** This is read in daylight. Body text against its
  actual rendered background, 4.5:1 floor, measured not guessed.

The one place to spend boldness: **the delivery code**. It is the only thing on the
screen the driver reads aloud to another human. Make it unmistakable — large, mono,
generously spaced. Everything around it stays quiet.

---

## Screen 0 — First run · `/driver/welcome` (`apps/mobile/src/app/driver/welcome.tsx`)

Shown once, the first time a driver signs in. It exists for two reasons, and the
second one matters more than the first.

**One: buyer onboarding is wrong for them.** The existing `/onboarding` asks what you
are here for — building a home, hiring a tradesperson — and a driver has no answer.
Without this screen the route guard sends them there and they are stuck (see
[ARCHITECTURE.md](ARCHITECTURE.md#gating-the-screens--and-the-one-real-blocker)).

**Two: the delivery code is the whole proof model, and nobody has ever explained it to
a driver.** A driver who does not understand why the code matters will reach for
*"Customer isn't here?"* the first time a customer is slow to find their phone. Every
one of those is a delivery the platform cannot defend in a damage claim. This screen is
the only moment anybody gets to say so.

```
┌──────────────────────────────┐
│ Welcome to Buy & Build       │
│ deliveries                   │
│                              │
│ Your name                    │
│ ┌──────────────────────────┐ │
│ │ Ravi Kumar               │ │
│ └──────────────────────────┘ │
│ Customers see this when you  │
│ are on the way.              │
│                              │
│ ── How a delivery works ──   │
│                              │
│  1  Take a job from the list │
│  2  Collect from the seller  │
│  3  Ask the customer for     │
│     their 6-digit code       │
│  4  Type it in. Done.        │
│                              │
│ ┌──────────────────────────┐ │
│ │ The code is your proof.  │ │
│ │ It is what shows you     │ │
│ │ handed the goods over.   │ │
│ │ Always ask for it — even │ │
│ │ when you know the        │ │
│ │ customer.                │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │      Start delivering    │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### What it collects

**The name, and nothing else.** It is already on the account from sign-up in most
cases — prefill it and let them correct it. Customers see it, so it should be the name
they would give at a gate, not a nickname.

Resist adding fields. Every one of them is a screen between a driver and their first
job, and there is no second surface asking for this — a driver who abandons here does
not deliver anything. If the client later wants vehicle details, that is a question to
put to him, not a field to invent here. **Open question, not a requirement.**

### What it must not be

- **Not skippable.** It sets `isOnboarded`, which is what lets the guard release them.
- **Not a carousel.** Three swipeable slides is how you get people tapping through
  without reading, and the one thing on this screen has to land.
- **Not a legal notice.** Nobody reads those. Four steps and one box.

### The submit

The same `/v1/auth/onboarding` endpoint, without `buyerRole`. **It does not accept a
driver yet** — the one backend change Phase 1 needs, and it is small. See
[API.md](API.md#onboarding-a-driver). Read the returned user back into the session:
the guard reads `isOnboarded` off the user, and the one that comes back is what closes
this screen, not the one you sent. The buyer screen already does this correctly at
`apps/mobile/src/app/onboarding.tsx:61` — copy that, including the comment.

### States

| State | What to show |
|---|---|
| Loading | Nothing — the name is already in the session, so there is nothing to wait for |
| Saving | Button disabled and labelled *Saving…* A double tap here creates two writes |
| Error | The server's `detail` above the button, and leave what they typed |
| Success | Straight to the job list. No confirmation screen — the list is the confirmation |

---

## Screen 1 — Job list · `/driver` (`apps/mobile/src/app/driver/index.tsx`)

### Layout

```
┌──────────────────────────────┐
│ Deliveries            [↻]    │
│ Signed in as Ravi · Sign out │
├──────────────────────────────┤
│ TO COLLECT (3)               │
│ ┌──────────────────────────┐ │
│ │ #BNB2419      ₹48,200    │ │
│ │ Collect: Sri Balaji Steel│ │
│ │ Deliver: Anand Kumar     │ │
│ │ Vidyanagar, 580021       │ │
│ │ Tomorrow morning         │ │
│ └──────────────────────────┘ │
│ …                            │
├──────────────────────────────┤
│ CARRYING NOW (1)             │
│ ┌──────────────────────────┐ │
│ │ #BNB2417      ₹12,400    │ │
│ │ Deliver: Sunita Rao      │ │
│ │ Gokul Road, 580030       │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

Split on `status`: `confirmed` → *To collect*, `dispatched` → *Carrying now*.
**Carrying now goes first if it is not empty** — a job in progress outranks a job not
started.

### What each card shows

Order code, total, where to collect (`sellerName`, or *"Our warehouse"* when it is
`null`), the customer's name, the address, and the slot.

**Never the delivery code.** The driver does not have it — the API does not send it —
because the customer reading it out at the door is the proof they were there. An earlier
version of this spec put the code on the card; that would have let a driver close a job
without meeting the customer.

The whole card is the tap target. Not a "View" link inside it.

### States

| State | What to show |
|---|---|
| Loading | Skeleton cards, not a bare spinner — the shape steadies the eye |
| Empty | *"Nothing to deliver right now."* Plus the refresh control. Not an error |
| Error | The server's `detail`, and a **Try again** button |
| Offline | *"Can't reach the server. Check your signal."* Distinct from an error |

Pull-to-refresh, and a visible refresh control for anyone who does not know the
gesture. **No timer polling** — drivers are on mobile data.

No install prompt, no "add to home screen" line — this is the app, it is already
installed. Delete that idea if you find it in an old branch.

---

## Screen 2 — One job · `/driver/[orderCode]`

Two modes, decided by `status`.

### Mode A — not yet taken (`confirmed`)

```
┌──────────────────────────────┐
│ ← #BNB2419                   │
│                              │
│ COLLECT FROM                 │
│ Sri Balaji Steel             │
│                              │
│ DELIVER TO                   │
│ Anand Kumar                  │
│ 3rd Cross, Vidyanagar        │
│ Hubballi 580021              │
│ Tomorrow morning             │
│                              │
│ [ 📞 Call Anand ]            │
│                              │
│ Order total      ₹48,200     │
│                              │
│ ┌──────────────────────────┐ │
│ │    Take this job         │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

**Call opens the dialer**: `Linking.openURL('tel:+919…')`. Not a copied number the
driver has to paste, and not a native module.

**Take this job** posts to `/dispatch`. On success the screen becomes Mode B and shows
the code. On `ALREADY_TAKEN`, say *"Another driver has already taken that one"*, remove
it from the list, and go back — do not leave it on screen looking available, or the
driver will tap again.

Disable the button while the request is in flight. A double tap here is one phone on a
bad connection, not a user being careless.

### Mode B — carrying it (`dispatched`)

```
┌──────────────────────────────┐
│ ← #BNB2419                   │
│                              │
│ DELIVER TO                   │
│ Anand Kumar                  │
│ 3rd Cross, Vidyanagar        │
│ Hubballi 580021              │
│                              │
│ [ 📞 Call Anand ]            │
│                              │
│ ── Ask the customer for ──   │
│    their delivery code       │
│                              │
│    ┌──────────────────┐      │
│    │   _ _ _ _ _ _    │      │
│    └──────────────────┘      │
│                              │
│ ┌──────────────────────────┐ │
│ │   Complete delivery      │ │
│ └──────────────────────────┘ │
│                              │
│  Customer isn't here?        │
└──────────────────────────────┘
```

The code field: `keyboardType="number-pad"`, `maxLength={6}`, `autoCorrect={false}`,
`autoFocus`, and an `accessibilityLabel` — "Delivery code" is enough, but it is not
optional. A six-digit field with no label is a field a screen reader calls "text input".

`number-pad` rather than `numeric`: no decimal point, no minus sign, and big targets
for someone typing one-handed at a gate.

On `DELIVERY_CODE_WRONG`: **stay on the screen**, keep what they typed, show the
message near the field, leave focus in it. Do not navigate, do not clear it. They will
have misheard a digit over traffic noise.

### The customer-absent path

*"Customer isn't here?"* is a quiet text link, not a second button. Tapping it opens a
confirmation step — not an immediate submit:

> **Deliver without the code?**
> This is recorded as a photo delivery, which is weaker proof than a code. Only do
> this when the customer isn't there and has told you where to leave the goods.
>
> [ Cancel ]  [ Yes, deliver without code ]

That friction is the entire point. If skipping the code is as easy as entering one,
every delivery becomes the weaker kind of proof, and the platform loses damage
arguments it should win. Make it reachable — a driver at a locked gate genuinely needs
it — and make it deliberate.

Once photo upload exists ([API.md](API.md#photos--the-endpoint-is-not-built-the-storage-under-it-is)), this step requires a
photo before the confirm button enables. Until then it posts `{ customerAbsent: true }`.

### Success

Do not just navigate away. Confirm what happened — *"Delivered. #BNB2419 is complete."*
— then return to the list after a beat, with that job gone. A driver needs to know it
registered before they walk back to the vehicle.

---

## States checklist

Every screen, all four. This is the thing that gets skipped and then reported as a bug.

- [ ] **Loading** — skeletons on the list, disabled button with a spinner on actions
- [ ] **Empty** — friendly, not an error
- [ ] **Error** — the server's `detail`, and a way to retry
- [ ] **Success** — visible confirmation, not just a silent navigation

---

## Accessibility floor

Not optional, and cheap if done as you go rather than retrofitted.

- `accessibilityRole` and `accessibilityLabel` on every control. An icon-only button
  with neither is announced as nothing at all
- `accessibilityLabel` on the code input
- 4.5:1 body contrast, measured against the actual rendered background
- 44pt minimum tap targets — use `hitSlop` rather than padding a control out of shape
- Errors announced, not just shown: `accessibilityLiveRegion="polite"` on Android, or
  `AccessibilityInfo.announceForAccessibility` when the error appears
- Survives the largest system font. Do not set fixed heights that clip scaled text —
  a driver reading a delivery code in the sun is the actual use case
- `AccessibilityInfo.isReduceMotionEnabled` before any transition

---

## Testing

Match the existing app suite — the app has 27 tests already; read them before writing
yours. Query by role and label rather than test id, which keeps the tests and the
accessibility honest together.

The highest-value test is not a screen test. `redirectFor` in `apps/mobile/src/lib/routeGuard.ts`
is a pure function with no renderer, and it decides whether a driver ever reaches these
screens at all — extend `routeGuard.test.ts` first, before any UI exists.

Worth a test each:

- The list splits correctly on `status`
- `ALREADY_TAKEN` removes the job from the list rather than leaving it
- A wrong code keeps the driver on the screen with their input intact
- Customer-absent cannot be submitted without passing the confirmation step
- A non-driver hitting `/driver` is refused

Do not test that the server enforces roles by mocking the client. That is
`apps/api/src/modules/delivery/delivery.test.ts`, and it already covers it.
