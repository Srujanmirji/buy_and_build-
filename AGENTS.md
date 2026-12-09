# Project Rules

Read this before writing any code.

## What this is

Buy & Build — an Indian marketplace combining property listings, construction materials delivery, and a local services directory in one platform.

## Stack

- **Backend:** Node.js 22 + Express 5, TypeScript strict
- **Web:** React 19 + Vite + React Router 7, Tailwind
- **Mobile:** React Native (Expo), Expo Router
- **DB:** PostgreSQL 16 + PostGIS, Drizzle ORM
- **Cache/queue:** Redis + BullMQ
- **Monorepo:** pnpm workspaces + Turborepo
- **Payments:** Cashfree (web/Android), Apple IAP (iOS subscriptions only)

## Commands

```bash
pnpm dev              # all apps
pnpm test             # vitest
pnpm lint             # eslint + prettier + tsc --noEmit
pnpm db:migrate       # drizzle-kit migrate
pnpm gen:contracts    # regenerate types from packages/contracts/openapi.yaml
```

Always run `pnpm lint` before saying a task is done.

## Conventions

- Folder structure: feature-first, not layer-first. See docs/architecture/ARCHITECTURE.md.
- Files `kebab-case.ts`, components `PascalCase.tsx`, DB columns `snake_case`.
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
- Match the style of `packages/ui/src/Button.tsx` for all React components.
- No `any`. No `@ts-ignore`. No `console.log` in committed code.

## Money and numbers

- Money is **integer paise**, always. Never float, never NUMERIC, never rupees.
- Discounts are **basis points** (`INTEGER`), not percentages.
- Ratings store `rating_sum` + `rating_count`; the average is computed on read.
- Format for display only via `packages/utils` — `formatINR`, `formatArea`, `formatPhone`.

## Contact gating — non-negotiable

Three states: locked, unlocked (viewer subscribed), public (owner subscribed).

When locked, the phone number **must be absent from the API response and from every serialised prop**. Never render a real number and hide it with CSS, blur, opacity, or a client-side check. Reveal is a separate authenticated `POST /leads/reveal`.

`ContactPanel` uses a discriminated union — the locked variant has no `phone` field in its type.

## Known gotchas

- Locked-contact leakage is the failure mode here. Check every serializer.
- N+1 queries are the top perf killer. Batch subscription/entitlement lookups; never query per row in a list.
- Filter and search state lives in the **URL**, not React state — results must be shareable and crawlable.
- Payment state comes from Cashfree's **signed webhook** or a server-side lookup at Cashfree, never the client redirect. Handlers must be idempotent.
- Geo queries need the GiST index. A missing one turns 8ms into 2s and still looks fine in review.
