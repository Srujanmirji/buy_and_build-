# Driver PWA — the screens

Two screens. Resist adding a third.

The user is standing outdoors, on a phone, in sunlight, possibly holding something.
Every design decision below follows from that and not from what looks good on a
desktop monitor.

---

## Design direction

**Do not invent a palette.** Use the existing system in `DESIGN_SYSTEM.md` — off-white
`#F9F9F9` ground, navy `#092634` text and structure, blue `#004E72` interaction, orange
`#FF6E42` for the primary action only.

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

## Screen 1 — Job list · `/driver`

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
│ │ Code 486946              │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

Split on `status`: `confirmed` → *To collect*, `dispatched` → *Carrying now*.
**Carrying now goes first if it is not empty** — a job in progress outranks a job not
started.

### What each card shows

Order code, total, where to collect (`sellerName`, or *"Our warehouse"* when it is
`null`), the customer's name, the address, and the slot. On a carrying-now card, the
delivery code as well, so a driver does not have to open the job to read it out.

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

Somewhere quiet at the bottom, one line: *"Add this to your home screen for quicker
access."* Do not build a custom install banner; Chrome offers its own.

---

## Screen 2 — One job · `/driver/:orderCode`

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

**Call is a real link**: `<a href="tel:+919…">`. Not a button with a handler.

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

The code field: `inputMode="numeric"`, `maxLength={6}`, `autoComplete="off"`, and a
real `<label>` — visually hidden is fine, present is not optional.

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

Once photo upload exists ([API.md](API.md#photos--not-built-yet)), this step requires a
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

- Visible keyboard focus on every control
- 4.5:1 body contrast, measured against the actual rendered background
- A real `<label>` on the code input
- 44px minimum tap targets
- No hover-only affordances — this is a touch device, there is no hover
- Errors in a container with `role="alert"` so a screen reader announces them
- Respect `prefers-reduced-motion` on any transition

---

## Testing

Match the existing frontend suite — vitest and `@testing-library/react`. Query by role
and label, not by test id, which keeps the tests and the accessibility honest together.

Worth a test each:

- The list splits correctly on `status`
- `ALREADY_TAKEN` removes the job from the list rather than leaving it
- A wrong code keeps the driver on the screen with their input intact
- Customer-absent cannot be submitted without passing the confirmation step
- A non-driver hitting `/driver` is refused

Do not test that the server enforces roles by mocking the client. That is
`backend/modules/delivery/delivery.test.ts`, and it already covers it.
