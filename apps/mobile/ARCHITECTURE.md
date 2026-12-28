# Architecture — Mobile App

Where things go, and why they go there.

---

## Layout

```
app/
├── README.md
├── AGENTS.md
├── ARCHITECTURE.md
├── TASKS-app.md
├── app.json                  # Expo config: name, icons, permissions, versions
                              # no eas.json yet: builds are in android/ and ios/ README.md
├── package.json
│
├── src/
│   ├── app/                  # Expo Router. File path = URL path; (groups) are left out of it.
│   │   ├── _layout.tsx       # providers: query client, session, theme
│   │   ├── (properties)/     # tabs for each section; screens shared by several tabs
│   │   ├── (materials)/      #   sit in combined groups such as (home,search,sell,saved)/
│   │   ├── (services)/
│   │   └── ...               # screens outside the tabs: material/, properties/, sell/
│   │
│   ├── features/             # one folder per domain, mirroring the website
│   │   ├── <domain>/         # screens' components, hooks and logic
│   │   └── ui/               # shared presentational pieces
│   │
│   └── lib/                  # app-wide code
│       ├── api.ts            # fetch wrapper: base URL, bearer token, problem parsing
│       └── session.ts        # the token in expo-secure-store, and who is signed in
│
├── android/                  # native build output — see below
└── ios/                      # native build output — see below
```

---

## The `android/` and `ios/` folders

**No screen, component or business logic goes in either of them.**

This is the part that most often gets misunderstood, so it is worth being
blunt: React Native is not two apps in two folders. Every screen is written
once, in TypeScript, in `src/`, and runs on both platforms. Building "the
Android app" and then "the iOS app" as separate codebases would throw away the
entire reason for choosing React Native.

What those folders actually are: Expo generates them from `app.json` when you
run `npx expo prebuild`. They hold Gradle files, `Info.plist`, manifests,
icons — the native scaffolding a build needs. They are **generated output**,
regenerated on demand, and are normally not committed.

They exist in this repo today to hold platform documentation and, later,
release notes and store metadata — things that genuinely differ per platform
and are not code.

**Change native configuration in `app.json`, not in these folders.** Edits made
directly to generated files are lost the next time anyone prebuilds, which is
a bug that appears weeks later and is very hard to trace.

The rare exception is a native module that needs a change prebuild cannot
express. That is what an Expo *config plugin* is for. Reach for one before
reaching for a hand edit, and write down why in [DECISIONS.md](../../docs/architecture/DECISIONS.md).

**Building with push alerts.** Two things are easy to miss:

- `google-services.json` must be in `apps/mobile/` before any Android prebuild, which
  stops without it. Git ignores it, so download it again from the Firebase console.
- Set `EXPO_PUBLIC_PUSH=true` for both the prebuild and the build. Without it the app
  hides its alert settings, never registers the phone, and shows no error.

---

## Talking to the API

One wrapper, in `src/lib/api.ts`. Everything goes through it so the base URL,
the bearer token and failure handling are decided once.

```
screen → feature hook (TanStack Query) → src/lib/api.ts → backend
                                              ↓
                                      @buybuild/contracts
                                      (types + Zod schemas)
```

- **Base URL** comes from config, not a literal. A physical device cannot
  reach `localhost` — that is the phone itself.
- **The token** is read from `expo-secure-store` and attached as
  `Authorization: Bearer <token>`. The app never uses cookies.
- **Failures** are RFC 9457 problem documents. Read `detail` — it is the
  sentence written for a person. The website's `src/shared/api/problem.ts` is the
  reference implementation.
- **Responses are parsed** with the generated Zod schema before use.

---

## Session

`src/lib/session.ts` owns the answer to "who is signed in", the same role
`sessionStore.ts` plays on the website.

1. Sign in posts `client: "native"` and gets `sessionToken` back in the body.
2. The token goes into `expo-secure-store`. Never anywhere else.
3. Every request carries it as a bearer token.
4. A `401` clears it and sends the user to sign in.

An unreachable server is **not** evidence that a session ended. Only a 401 is.
Signing people out because their train went through a tunnel is a bug the
website already had once.

---

## What the app does not have

- **No admin console.** It is a desktop tool. There is no reason to carry it.
- **No agent workspace.** Still on browser storage, and parked by the client.
- **No seller onboarding.** A seven-step form with document uploads, and the
  uploads have nowhere to be stored yet.

Adding a screen here has a cost the website does not: it has to be maintained
in two clients and shipped through a store review. Earn it.
