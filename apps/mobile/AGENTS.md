# AGENTS — Mobile App

Stack, commands, and the rules that are not negotiable. Read
[ARCHITECTURE.md](ARCHITECTURE.md) for where things go, and
[DESIGN.md](DESIGN.md) down to its Decision log before building or changing any
screen: it holds the approved design and the platform rules. Search the log only for
the part you are changing; the 24 December dark design in it has been replaced. Log every
design decision there the same day.

---

## Stack

| Concern         | Choice                                                      |
| --------------- | ----------------------------------------------------------- |
| Framework       | React Native via **Expo** (managed, Continuous Native Generation) |
| Language        | TypeScript, strict                                           |
| Navigation      | Expo Router (file-based, `src/app/`)                         |
| API types       | `@buybuild/contracts` — generated, never hand-written        |
| Server state    | TanStack Query                                               |
| Device storage  | `expo-secure-store` — the session token and a few small saved values. AsyncStorage is not installed. |

Android and iPhone are released together (decided 24 December 2026). See
[ANDROID.md](ANDROID.md) and [IOS.md](IOS.md).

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
`localhost` is the phone, not your laptop — set
`EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:4000`.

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
const order = await apiRequest('/v1/...', parsedWith(zOrder));
```

Use `apiRequest` from `src/lib/api.ts` (`apiUpload` for files), not a hand-rolled
`fetch`: it adds the token, app headers, time limit and error handling. Use
`parsedList` only for public lists, never a person's own data: it drops entries it
cannot read.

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

These override the root AGENTS.md: `.ts` files are camelCase, shared parts come from
`src/features/ui/` (not `packages/ui`), and tests use `node:test`, not vitest or Jest.

- Components: `PascalCase`, one per file
- Hooks: `useThing`, beside their feature in `src/features/<domain>/`; app-wide ones in
  `src/lib/`
- Screens: route files in `src/app/`, thin — they wire hooks to a component
- Comments explain **why**, not what. If the reason is not obvious in six
  months, write it down.
- Every task ends with `typecheck`, `lint` and `test` passing.
