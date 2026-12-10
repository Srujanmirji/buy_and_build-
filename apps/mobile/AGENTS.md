# AGENTS — Mobile App

Stack, commands, and the rules that are not negotiable. Read
[ARCHITECTURE.md](ARCHITECTURE.md) for where things go, and
[DESIGN.md](DESIGN.md) before building or changing any screen: it holds the approved
design, the platform rules and the design decision log. Log every design decision
there the same day.

---

## Stack

| Concern         | Choice                                                      |
| --------------- | ----------------------------------------------------------- |
| Framework       | React Native via **Expo** (managed, Continuous Native Generation) |
| Language        | TypeScript, strict                                           |
| Navigation      | Expo Router (file-based, `src/app/`)                         |
| API types       | `@buybuild/contracts` — generated, never hand-written        |
| Server state    | TanStack Query                                               |
| Secure storage  | `expo-secure-store` — session token only                     |
| Other storage   | AsyncStorage — never for anything secret                     |

Android first. iOS after.

---

## Commands

Run from the repo root unless stated.

```bash
pnpm --filter @buybuild/app start        # Expo dev server
pnpm --filter @buybuild/app android      # run on a device or emulator
pnpm --filter @buybuild/app typecheck
pnpm --filter @buybuild/app lint
pnpm --filter @buybuild/app test
pnpm gen:contracts                       # after any packages/contracts/openapi.yaml change
```

The backend must be running and reachable. On a physical Android device
`localhost` is the phone, not your laptop — set the API base URL to your
machine's LAN address.

---

## Hard rules

### The session token goes in the Keychain. Nowhere else.

The app authenticates by sending `client: "native"` to
`POST /v1/auth/msg91/verify`, which returns `sessionToken` in the body and sets
no cookie. Every later request carries it as `Authorization: Bearer <token>`.

That token is a live session. It goes in **`expo-secure-store`** — the iOS
Keychain and Android Keystore — and never in AsyncStorage, Redux, a Zustand
store that persists, a log line, or an error report. AsyncStorage is plain
files on disk; on a rooted or jailbroken device it is readable.

The website deliberately never sees its own token: it gets an HttpOnly cookie
instead, so a script that gains a foothold cannot read the session and use it
elsewhere. The app has no such protection to fall back on, which is exactly
why where the token is stored matters more here, not less.

### Never hand-write an API type

Import from `@buybuild/contracts`. A hand-written `interface Order` is a copy
that silently goes stale the moment the contract changes — the compiler cannot
warn you about a shape you invented.

### Validate every response at the boundary

Parse with the generated Zod schema before using the data. The server is
trusted; the network in between is not, and neither is a stale app talking to
a newer API.

```ts
const parsed = zOrder.safeParse(await response.json());
if (!parsed.success) throw new Error('The server returned an unexpected response.');
```

### Money is integer paise

Same rule as the backend and the website. `pricePaise: 38000` is ₹380. Never
put money in a float, never do arithmetic on rupees. Format for display only.

### Prices and totals come from the server

The app may show a total it calculated, but the server decides what is charged.
Never send a price in a request and never trust one the app worked out — the
backend recomputes every order from the catalogue for this reason.

### No secrets in the bundle

A shipped app can be unpacked. `EXPO_PUBLIC_*` values are readable by anyone
who downloads it. The Cashfree **client secret**, the MSG91 auth key, and the
database URL are server-side only and must never appear here. Checkout only
ever needs the payment session id the API returns.

### Do not write screens in `android/` or `ios/`

Those folders are native build output. See
[ARCHITECTURE.md](ARCHITECTURE.md#the-android-and-ios-folders).

---

## Conventions

- Components: `PascalCase`, one per file
- Hooks: `useThing`, in `src/hooks/`
- Screens: route files in `src/app/`, thin — they wire hooks to a component
- Comments explain **why**, not what. If the reason is not obvious in six
  months, write it down.
- Every task ends with `typecheck`, `lint` and `test` passing.
