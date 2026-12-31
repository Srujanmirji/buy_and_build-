# Buy & Build — Frontend Security Policy & Guidelines

## Non-Negotiable Contact Gating Rules

- **Three Contact States**: Locked, Unlocked (viewer subscribed), Public (owner subscribed).
- **Zero Locked Contact Leakage**: Phone numbers for locked contacts MUST NOT be present in API responses, serialized props, DOM elements, or hidden via CSS blur/opacity.
- **Reveal Action**: Reveal is an explicit authenticated server request (`POST /leads/reveal`).

## Data Handling & PII

- No raw Aadhaar numbers, PAN numbers, or KYC document images are stored or processed on the web client.
- No sensitive credentials, auth tokens, or private user data stored in `localStorage` or `sessionStorage`.
- No environment variables containing secret keys in `VITE_` variables. `.env.example` contains public metadata only.

## API Boundary Security

- No direct `fetch` calls, fake tokens, or unauthenticated mock endpoints.
- All HTTP requests will flow through typed SDK feature hooks once backend infrastructure is available.

## Content Security Policy and Shared Caches

- The policy is set per render in `apps/web/src/entry.server.tsx`, with a fresh script nonce and no `'unsafe-inline'`.
- Public pages (home, search, listing, place, project, materials) are sent with a `Cache-Control` that lets a shared cache in front of the site keep them (`apps/web/src/shared/lib/public-page-cache.ts`). The site runs on Railway only, and this repository sets up no such cache. Where there is one, a cached copy, its nonce included, goes to every visitor until the cache refreshes it (a listing page, and the search, properties and place pages that list them, within about two minutes; other public pages within about 70).
- So on a page served from a shared cache the nonce is public, and `script-src` protects no more than `'self'` and the listed hosts. This is accepted: React escapes all listing and user text, and nothing renders user-supplied HTML. If an HTML injection is ever found on a cached page, the nonce does not limit it, so fix the injection first.
- Moving those pages to a hash- or `strict-dynamic`-based `script-src` would remove the trade-off. It is not a drop-in change, because the inline hydration data differs on every page.

## Sessions and Staff Rights (API)

- A session carries staff rights for 12 hours from sign-in. After that it stays signed in as an ordinary customer, and a staff route ends it (`SESSION_INVALID`).
- Money and role changes need a sign-in from the last 30 minutes (`STAFF_SIGN_IN_AGAIN`). The website asks for a new code and sends the request again.
- The website ends a staff session after 30 minutes with nobody using the admin area. The page is hidden until the same person signs in again, then shows what was typed.
- `POST /v1/auth/logout-others` ends every other session of the account and removes its push devices. The asking session stays.

## Secret Check

- CI runs gitleaks over the commits of each pull request.
- To also check staged changes before each commit, install gitleaks and run `git config core.hooksPath .githooks` once in your clone (hooks in `.git/hooks` then no longer run).
