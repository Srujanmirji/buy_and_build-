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

Keep the upload key in the team's password manager. Do not commit a keystore
to this repository.

---

## Building

There is **no `eas.json`** in this repository. The EAS project in `app.json` is
used only for push alerts, so builds are made on a Mac with Expo prebuild and
Gradle. The iPhone steps are in [ios/README.md](../ios/README.md).

### The addresses every release build needs

They are compiled into the app, and a build without the first two refuses to
start (`src/lib/config.ts`). None of them is a secret.

```bash
export EXPO_PUBLIC_API_BASE_URL=https://api.buynbuild.in
export EXPO_PUBLIC_ASSET_BASE_URL=https://www.buynbuild.in
export EXPO_PUBLIC_PUSH=true   # without it the app has no alerts and shows no error
# EXPO_PUBLIC_MATERIALS_ORDERING stays unset: materials take enquiries only.
```

### Steps, from a clean copy

Needs Node (`.nvmrc`), pnpm, JDK 17 (`JAVA_HOME`) and the Android SDK
(`ANDROID_HOME`). Run the exports above first.

```bash
git clone https://github.com/Srujanmirji/buy_and_build-.git release && cd release
pnpm install --frozen-lockfile
cd apps/mobile
# Put google-services.json (Firebase console) here first: git ignores it, and prebuild stops without it.
npx expo prebuild -p android --clean --no-install
cd android
./gradlew assembleRelease   # an APK for testing on a phone
./gradlew bundleRelease     # the AAB that Play takes
```

`expo prebuild` rewrites `apps/mobile/package.json` and deletes this README.
Never commit that: `git restore` both.

As prebuild generates it, a release build is **signed with the debug key**,
which Play refuses. For an upload, give Gradle the upload key from outside the
repository, in `~/.gradle/gradle.properties` on the build machine:

```properties
android.injected.signing.store.file=/absolute/path/upload.keystore
android.injected.signing.store.password=...
android.injected.signing.key.alias=upload
android.injected.signing.key.password=...
```

This signing step **has not been tried yet**: no upload key is recorded. Before
the first upload, make the key, save it and its passwords in the team's password
manager, and confirm the bundle's signer with
`keytool -printcert -jarfile app/build/outputs/bundle/release/app-release.aab`.

`versionCode` must increase on every upload. `version` is the human-readable
string. Both live in `../app.json`.

### Releasing

- After 1.0, release in stages (Play: a percentage rollout), and watch before
  widening it. Play does not offer stages for the first release.
- A bad release cannot be taken back from phones. Ship a fixed build, or raise
  `MIN_APP_VERSION` on the API to make the bad one ask to be updated.
- At least two people need release rights in Play Console and App Store Connect,
  and access to the upload key. Have the second one build from these notes.

### If the team moves to EAS

Create `apps/mobile/eas.json` with this, run `eas init`, and replace the steps
above. It has not been run.

```json
{
  "cli": { "appVersionSource": "local" },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api-production-6c29.up.railway.app",
        "EXPO_PUBLIC_ASSET_BASE_URL": "https://www.buynbuild.in"
      }
    },
    "production": {
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api-production-6c29.up.railway.app",
        "EXPO_PUBLIC_ASSET_BASE_URL": "https://www.buynbuild.in"
      }
    }
  }
}
```

---

## Testing on a real device

A phone on your network cannot reach `localhost` — that is the phone itself.
Point the API base URL at your machine's LAN address and make sure the backend
listens on it.

Test on a real device before release, not only an emulator. Emulators do not
show you slow networks, small screens, aggressive battery management, or how
the Keystore behaves.
