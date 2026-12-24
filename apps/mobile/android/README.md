# Android

Ships together with the iPhone app.

**No app code lives here.** Screens are written once in `../src/`. This folder
is native build output that Expo generates from `../app.json` — see
[ARCHITECTURE.md](../ARCHITECTURE.md#the-android-and-ios-folders).

---

## What actually belongs here

- Store listing copy and screenshots
- Release notes per version
- Any Gradle change that a config plugin genuinely cannot express, written
  down in [DECISIONS.md](../../../docs/architecture/DECISIONS.md) with the reason

## What does not

- Screens, components, hooks, API calls — all in `../src/`
- Permissions, icons, splash, app name, version — all in `../app.json`
- Signing keys and keystores — **never** commit these

---

## Before anything can ship

### Whose account

**The client's. Not the developer's, and not the developer's "for now".**

The account holder is the publisher. The store listing carries their name, they
accept the developer agreement, they answer for policy violations and consumer
complaints, and anything sold inside the app is paid to their bank against
their PAN. An app published from a contractor's personal account puts a
business's revenue and liability in the wrong place, and leaves whoever holds
the account holding the app if the engagement ends.

The client creates the account and **adds the developer as a user** with
release permissions. All the work happens without owning the liability.

Do not publish from a personal account intending to transfer later. App
transfers between accounts are a formal process with conditions attached, and
they would happen at launch under time pressure. Starting in the right account
costs nothing.

### Play Console account

One-time $25, no annual fee.

Register as an **organisation**, not an individual. The difference is not
cosmetic:

| | Individual | Organisation |
| --- | --- | --- |
| Closed test before public release | **12 testers, 14 continuous days** | not required |
| D-U-N-S number needed | no | **yes** |

The 14-day testing requirement on individual accounts is the one that quietly
costs two weeks at the worst possible moment.

#### What a D-U-N-S number is

A nine-digit identifier for a business, issued by Dun & Bradstreet — a private
company that maintains a global business registry. Apple and Google use it to
confirm a company is a real legal entity without having to verify registration
documents country by country. It is what makes the store listing say
"Buy & Build" rather than a person's name.

- **Free.** Anyone charging for one is selling something you do not need.
- **Days to issue** — commonly about five business days, sometimes longer.
- **Apply through Apple's D-U-N-S lookup form** even though Android ships
  first. It checks whether the business already has one and requests it if
  not, and Google accepts the same number.
- The business **may already have one** without anyone knowing. Check first.

Applications stall on mismatched details. The legal business name, registered
address and phone number must match official records exactly — the registered
entity name, not the trading name. D&B is registering a legal entity, so that
entity has to exist; GST is a separate tax registration and does not stand in
for it.

_These rules change. Check the current requirements on the Play Console signup
page rather than trusting this table._

### Package name

Something like `in.buynbuild.app`. **Permanent** — it cannot be changed once
the app is published, and it is how the Play Store identifies the app forever.
Decide it deliberately.

### Signing

Use **Play App Signing**: Google holds the app signing key, you hold an upload
key. If the upload key is lost it can be reset. Without Play App Signing, a
lost signing key means you can never update the app again — you would have to
publish a new listing and lose every install and review.

EAS manages the upload key. Do not commit a keystore to this repository.

---

## Building

```bash
pnpm --filter @buybuild/app android              # local, on device or emulator
eas build --platform android --profile preview   # shareable build
eas build --platform android --profile production
```

`versionCode` must increase on every upload. `version` is the human-readable
string. Both live in `../app.json`.

---

## Testing on a real device

A phone on your network cannot reach `localhost` — that is the phone itself.
Point the API base URL at your machine's LAN address and make sure the backend
listens on it.

Test on a real device before release, not only an emulator. Emulators do not
show you slow networks, small screens, aggressive battery management, or how
the Keystore behaves.
