# Frontend Code & Security Review — Buy N Build

**Reviewed:** `frontend/` (React 19 + Vite 6 + TypeScript + Tailwind, `react-router` v7)
**Date:** 2026-08-10
**Scope:** Full `src/` tree (~175 files), config files, and test suite. Static review only — a live `pnpm typecheck && pnpm lint && pnpm test` run was not performed in this pass because it requires the full monorepo workspace (the `packages/` workspace dependencies weren't pulled in); recommend running those locally to confirm a clean baseline.

## Overall picture

This is currently a **frontend-only mock/prototype**: there isn't a single `fetch`, `axios` call, or `import.meta.env` reference anywhere in `src/`. Every page renders from local TypeScript fixture files (`*Fixtures.ts`), and the two flows that do persist data (agent onboarding, ads, location, homepage-ad dismissal) write straight to `localStorage`/`sessionStorage` rather than to a backend. That's a reasonable stage to be at, but it means the "security check" below is really about the patterns being set now — several of them will become real vulnerabilities the moment real auth and a real backend are wired in, if not corrected first.

The code itself is in good shape for a prototype: strict TypeScript (zero `any` usage anywhere), no stray `console.log`s, no `eval`/`dangerouslySetInnerHTML`/`innerHTML` assignment, all 45 `<img>` tags have `alt` text, external links correctly use `rel="noopener noreferrer"`, and there's a real Vitest suite (14 spec files) covering onboarding, ads, legal pages, routing, and accessibility.

## Findings

### High — `/admin` has no authentication guard

`src/routes/router.tsx` mounts `AdminPage` directly on `/admin` with no wrapper, no login check, nothing:

```tsx
{ path: 'admin', element: <AdminPage /> },
```

Compare this to the agent portal, which wraps every protected route in `AgentWorkspaceGuard` (`src/features/agent/components/layout/AgentWorkspaceGuard.tsx`), redirecting unauthenticated visitors to login. The admin console (KYC queue, user manager, ledger, audit log, ads manager) has no equivalent. Right now it only renders mock data, so there's no live breach — but it's also imported eagerly (not `lazy()`-loaded like `SupportPage`/`AgentIntroPage`/legal pages are), so the entire ops-console bundle ships to every visitor today, and the _pattern_ of "protected route = plain route" is the one that will leak real operational data once this is wired to a real API. This needs a guard (and ideally route-level code-splitting) before any real backend integration lands.

### Medium — `/account` is also unguarded, and there's no app-wide session state

`AccountPage` is mounted the same way — no guard. More fundamentally, the app has no shared auth/session context at all. `AuthPage.tsx` keeps the signed-in `user` in a local `useState` that's thrown away on navigation; `Header.tsx` always renders a static "Sign In" link regardless of whether `AuthPage`'s local state thinks someone is logged in. Three different flows (buyer login, agent onboarding, seller onboarding) each invented their own ad-hoc notion of "am I authenticated," none of which talk to each other. Before wiring a real backend, this needs one shared auth store (context, or a small state library) that `Header`, `AccountPage`, `AdminPage`, and the route guards all read from.

### Low — Seller "Save & Continue Later" doesn't actually save anything

`SellerPage.tsx` holds the onboarding draft in a plain `useState` with no persistence layer at all (confirmed: no `localStorage` reference anywhere under `features/seller/`). The UI shows "✓ Draft progress saved in-memory securely!" when the user clicks Save & Continue Later, but a refresh or closed tab loses everything. This is safe (nothing sensitive leaks) but is a functional/UX gap — the copy promises persistence the code doesn't deliver. If this is intentional pending a backend, consider softening the copy in the meantime.

### Good practice worth keeping

- **Agent onboarding deliberately avoids persisting credentials.** `AgentAccountData` in `features/agent/types.ts` has an explicit code comment explaining why no password field exists on the type — `AgentService.saveDraft()` persists the whole object to `localStorage`, so a credential there would land on disk in plaintext. `seller-onboarding.test.tsx` (test 10) asserts sensitive values never land in storage. This is exactly the right instinct; it just needs to be applied consistently (see the seller `password`/`confirmPassword` fields below).
- Note for later: `SellerAccountForm` (`features/seller/types.ts`) _does_ have `password`/`confirmPassword` fields, and `AccountStep.tsx` collects them into the same `SellerApplication` object the agent flow was careful to keep credential-free. Today this is harmless because the seller flow isn't persisted to storage at all (see the Low finding above) — but if seller draft persistence is added later using the same pattern as the agent flow, this field needs to be stripped out first, exactly as was done for agents.

### Architecture / maintainability notes

- Several page components are large single files: `MaterialsPage.tsx` (~42KB), `ServicesPage.tsx` and `PropertiesPage.tsx` (~34KB each), `Footer.tsx` and `SupportPage.tsx` (~33KB each), `PropertiesMegaMenu.tsx` (~27KB). Worth breaking into smaller components as these pages grow, both for review-ability and to keep re-renders scoped.
- Route-level code splitting is applied inconsistently: legal pages, support, and the agent portal are `lazy()`-loaded, but `AdminPage`, `SellerPage`, `MaterialsPage`, `PropertiesPage`, and `ServicesPage` are all eager imports in `router.tsx`. Given `AdminPage` alone pulls in nine sub-components, lazy-loading it would both fix part of the security exposure above and shrink the initial bundle.
- `ErrorBoundary.componentDidCatch` is a no-op (comment says "logged to error reporting infrastructure if present" but nothing is actually wired up) — fine for now, but worth a tracking note so it isn't forgotten once you add real error monitoring.

## What's clean

No hardcoded secrets/API keys, no XSS-prone patterns, no unsafe redirects, correct `rel` attributes on external links, full `alt` text coverage, zero `any` in the codebase, no leftover debug logging, and a genuinely useful test suite already in place (routing, ads, onboarding flows, accessibility smoke tests, legal pages). The mock-data boundary is also clean — nothing pretends to be more "real" than it is, which will make wiring up the actual backend straightforward.

## Suggested next steps, roughly in priority order

1. Add a real auth guard to `/admin` (and `/account`) before any backend work lands there — reuse or generalize `AgentWorkspaceGuard`.
2. Introduce one shared session/auth context that `Header`, route guards, and account pages all read from, instead of three independent local-state implementations.
3. Lazy-load `AdminPage` (and ideally `SellerPage`) the same way `SupportPage`/legal pages already are.
4. Decide whether seller draft persistence is coming; if so, strip `password`/`confirmPassword` off the persisted type first, following the pattern already used for agents.
5. Run `pnpm typecheck && pnpm lint && pnpm test` from the repo root to confirm a clean baseline before the next feature push (not run in this review).

---

## Resolution — 2026-08-10

All five items above were actioned. Baseline confirmed: `pnpm typecheck`, `pnpm lint`,
`pnpm build` clean and **141 tests passing** (up from 135).

| #   | Finding                                 | Status                                                                                                                               |
| --- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `/admin` unguarded                      | **Fixed** — `RequireAuth role="admin"` in `src/app/RequireAuth.tsx`                                                                  |
| 2   | `/account` unguarded, no shared session | **Fixed** — `src/lib/sessionStore.ts` is now the single source; `Header`, `AuthPage`, and both guards read from it                   |
| 3   | Inconsistent code splitting             | **Fixed** — `AdminPage`, `AccountPage`, `SellerPage` now `lazy()`                                                                    |
| 4   | Seller credential fields                | **Documented** — fields kept (the form uses them, nothing persists them); `types.ts` now carries the strip-before-persisting warning |
| 5   | Seller "saved" copy overpromised        | **Fixed** — copy now says progress lasts for the session only                                                                        |

Bundle effect of item 3: initial chunk **747 kB → 556 kB** (gzip 175 kB → 145 kB). The
106 kB admin console and 86 kB seller flow no longer reach anonymous visitors at all.

### Two things this review did not surface

**The test environment could not exercise any router redirect — now fixed.** Under jsdom,
React Router 7's data router builds a `Request` carrying an abort signal for every
navigation. jsdom supplies `AbortController`/`AbortSignal` but not `Request`, so `Request`
came from Node's undici, which brand-checks the signal against _its own_ `AbortSignal` —
unreachable, because jsdom's globals shadow it. Every navigation threw
`Expected signal to be an instance of AbortSignal`, breaking `router.navigate()`, loader
`redirect()`, and `<Navigate>` alike.

The insidious part: navigation failed **silently**. A redirect test written against
`createMemoryRouter` would render nothing, assert nothing useful, and pass.

`src/test/setup.ts` now installs a `Request` subclass that retries without the signal when
undici rejects it. The only capability lost is aborting an in-flight navigation, which no
test depends on; real browsers have one consistent `AbortSignal` and never take that path.
`src/test/route-guards.test.tsx` consequently drives the **real** route config and asserts
on resulting pathnames, so removing a guard from `router.tsx` fails a test (verified by
mutation: deleting the `/admin` guard fails 3 of 7).

**`RequireAuth` hides UI; it does not protect data.** Any client-side guard is bypassable.
It is the correct fix for the _bundle exposure_ the review identified, and it establishes
the pattern — but the moment `/admin` talks to a real API, the server must re-check identity
and role on every privileged endpoint and refuse to send privileged data to an unauthorised
client. Both `RequireAuth.tsx` and `sessionStore.ts` carry this warning in-file. The session
should move to an httpOnly cookie when the backend lands.
