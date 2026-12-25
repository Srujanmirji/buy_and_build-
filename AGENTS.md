# Project Rules

Read this before writing any code.

## What this is

Buy & Build — an Indian marketplace combining property listings, construction materials delivery, and a local services directory in one platform.

## Stack

- **Backend:** Node.js 26 + Express 5, TypeScript strict
- **Web:** React 19 + Vite + React Router 7, Tailwind
- **Mobile:** React Native (Expo), Expo Router
- **DB:** PostgreSQL 18 (pg_trgm; no PostGIS, Railway does not offer it), Drizzle ORM
- **Cache:** Redis (ioredis), optional, public reads only. No job queue.
- **Monorepo:** pnpm workspaces + Turborepo
- **Payments:** Cashfree for web and for materials orders. Premium in the apps: Apple IAP on iOS, Google Play Billing only on Android (docs/architecture/DECISIONS.md, "backend first", 2026-12-19)

## Commands

```bash
pnpm dev              # api + web; mobile: pnpm --filter @buybuild/app start
pnpm test             # vitest in web; node:test in api, mobile, utils
pnpm typecheck        # tsc in every package
pnpm lint             # eslint; in api and contracts, tsc only
pnpm format:check     # prettier; not run by CI
pnpm build
pnpm db:migrate       # drizzle-kit migrate
pnpm gen:contracts    # regenerate types from packages/contracts/openapi.yaml
```

Before saying a task is done, run `pnpm typecheck`, `pnpm lint` and the tests of each package you touched. After changing `openapi.yaml`, run `pnpm gen:contracts` and include the result; CI fails on a diff.

Single-file, lock and browser tests: docs/engineering/TESTING.md. `pnpm test` skips `*.locks.test.ts`; they need a local Postgres and their own command.

## Conventions

- Folder structure: feature-first, not layer-first. See docs/architecture/ARCHITECTURE.md.
- Files `kebab-case.ts` (mobile: `camelCase.ts`), components `PascalCase.tsx`, DB columns `snake_case`.
- Modules only touch their own DB schema. No cross-schema JOINs except FKs to `identity.users`. Cross-module access goes through a service interface.
- No barrel files (`index.ts` re-exports) — they break tree-shaking.
- Types come from `packages/contracts`, generated from `packages/contracts/openapi.yaml`. Never hand-write an API type.
- Every list surface ships four states: loading skeleton, empty, error, populated.

## Rules

- Do not add a new dependency without asking first.
- Do not edit `packages/contracts/generated/`, `apps/api/db/migrations/meta/`, or any `*.gen.ts`.
- Do not refactor code you weren't asked to touch.
- If a task is ambiguous, ask instead of guessing.
- Match the style of `apps/api/src/modules/estate/listings/listings.service.ts` — that file is the reference.
- Match the style of `packages/ui/src/Button.tsx` for web components; for mobile, follow `apps/mobile/AGENTS.md`.
- No `any`. No `@ts-ignore`. No `console.log` in committed code.

## Money and numbers

- Money is **integer paise**, always. Never float, never NUMERIC, never rupees.
- Discounts are **basis points** (`INTEGER`), not percentages.
- Ratings store `rating_sum` + `rating_count`; the average is computed on read.
- Format for display only via `packages/utils` — `formatINR`, `formatArea`, `formatPhone`.

## Contact gating — non-negotiable

Three states: locked, unlocked (viewer subscribed), public (owner subscribed).

When locked, the phone number **must be absent from the API response and from every serialised prop**. Never render a real number and hide it with CSS, blur, opacity, or a client-side check. Reveal is a separate authenticated `POST /v1/contact-reveals`.

`ContactPanel` uses a discriminated union: on web the locked variant has no `phone` field; on mobile no `ContactState` variant has one.

## Known gotchas

- Locked-contact leakage is the failure mode here. Check every serializer.
- N+1 queries are the top perf killer. Batch subscription/entitlement lookups; never query per row in a list.
- Filter and search state lives in the **URL**, not React state — results must be shareable and crawlable.
- Payment state comes from the provider, never the client redirect or the app. Orders: Cashfree's **signed webhook** or a server-side lookup at Cashfree. Subscriptions (Cashfree, Apple, Google Play): a notification only names a purchase to look up; never take status from its body. Handlers must be idempotent.
- No PostGIS or GiST index. For nearest-point queries follow `findNearest` in `apps/api/src/modules/geo/geo.repository.ts`.
