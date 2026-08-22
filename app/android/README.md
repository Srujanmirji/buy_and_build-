# Android

The platform we ship first.

**No app code lives here.** Screens are written once in `../src/`. This folder
is native build output that Expo generates from `../app.json` — see
[ARCHITECTURE.md](../ARCHITECTURE.md#the-android-and-ios-folders).

---

## What actually belongs here

- Store listing copy and screenshots
- Release notes per version
- Any Gradle change that a config plugin genuinely cannot express, written
  down in [DECISIONS.md](../../DECISIONS.md) with the reason

## What does not

- Screens, components, hooks, API calls — all in `../src/`
- Permissions, icons, splash, app name, version — all in `../app.json`
- Signing keys and keystores — **never** commit these

---

## Before anything can ship

### Play Console account

One-time $25, no annual fee.

Register as an **organisation**, not an individual. The difference is not
cosmetic:

| | Individual | Organisation |
| --- | --- | --- |
| Closed test before public release | **12 testers, 14 continuous days** | not required |
| D-U-N-S number needed | no | **yes** |

The D-U-N-S number is free but takes days to issue, so apply for it early —
alongside the GST registration, not after the app is built. The 14-day testing
requirement on individual accounts is the one that quietly costs two weeks at
the worst possible moment.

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
