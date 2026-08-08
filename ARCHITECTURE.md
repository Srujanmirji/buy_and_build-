# Architecture

## Repo structure

```
apps/
  api/          Express entrypoint — composes modules, no business logic
  worker/       BullMQ entrypoint — same modules, different trigger
  web/          React + Vite
  mobile/       React Native (Expo)
modules/        Backend domain modules — the real code lives here
packages/
  contracts/    Zod schemas + types generated from openapi.yaml
  sdk/          Typed API client, used by web and mobile
  ui/           Web-only primitives
  utils/        Formatters, money helpers
  config/       eslint, tsconfig, tailwind preset
```

**Rule:** a new domain gets a new folder under `modules/`. A new UI feature gets a new folder under `features/`. Nothing goes in `packages/` unless at least two consumers use it.

## Backend module layout

```
modules/estate/
  estate.routes.ts       HTTP only — parse, authorize, delegate
  estate.service.ts      business logic, transactions, events
  estate.repository.ts   SQL / Drizzle — the only file that touches the DB
  estate.schema.ts       Drizzle table definitions
  estate.mapper.ts       row → domain → DTO
  estate.events.ts       domain events this module emits
  __tests__/
```

### Backend boundaries

| Layer        | Can import                                                | Cannot import                       |
| ------------ | --------------------------------------------------------- | ----------------------------------- |
| `routes`     | service, contracts                                        | repository, schema, other modules   |
| `service`    | repository, mapper, other modules' **service interfaces** | routes, other modules' repositories |
| `repository` | schema, mapper                                            | routes, service, any other module   |
| `mapper`     | contracts                                                 | everything else                     |

**The rule that makes this a modular monolith and not a ball of mud:** a module may only query its own DB schema. No cross-schema JOINs except foreign keys to `identity.users`. Cross-module data comes from a service interface or a domain event, never a direct query.

Breaking any of these needs a DECISIONS.md entry.

## Frontend structure

```
apps/web/src/
  routes/              route definitions + loaders only
  features/
    properties/
      components/
      hooks/           useQuery / useMutation wrappers
      api.ts           thin calls into packages/sdk
      types.ts         view models, not API types
    marketplace/
    services/
    seller/
    admin/
  components/          shared across 2+ features
  lib/                 formatters, guards, constants
```

### Frontend boundaries

| Layer        | Can import                      | Cannot import        |
| ------------ | ------------------------------- | -------------------- |
| `routes`     | features, components            | sdk directly         |
| `features/x` | components, lib, sdk, contracts | **another feature**  |
| `components` | lib, ui                         | features, sdk        |
| `lib`        | contracts                       | features, components |

A feature never imports from a sibling feature. If two need the same thing, it moves up to `components/` or `lib/`.

## Data flow

```
Component → feature hook → packages/sdk → HTTP
                                            ↓
                              routes → service → repository → Postgres
```

- **UI never calls the SDK directly.** It goes through a feature hook, so caching, retries and error shape stay consistent.
- **Services never return database rows.** Repositories return domain models via the mapper; DTOs are produced at the route boundary.
- **Repositories know nothing about HTTP.** No request objects, no status codes, no auth logic.
- **Routes contain no business logic.** Parse input, check capability, call one service method, serialize the result.

## State management

| State                                | Where                                                |
| ------------------------------------ | ---------------------------------------------------- |
| Server data                          | TanStack Query. Query keys colocated in the feature. |
| Filters, search, sort, pagination    | **The URL.** Must be shareable and crawlable.        |
| Cart, transient UI (drawers, toasts) | Zustand, one small store each                        |
| Session                              | httpOnly cookie, read by the SDK                     |

Query hooks live next to the screen that uses them, not in a global file. If you're reaching for a third Zustand store, the state probably belongs in the URL or in Query's cache.

## Where things go

| Thing                      | Location                                               |
| -------------------------- | ------------------------------------------------------ |
| New API endpoint           | `modules/[x]/[x].routes.ts` + `.service.ts`            |
| New DB table               | `modules/[x]/[x].schema.ts` + a Drizzle migration      |
| New screen                 | `apps/web/src/features/[x]/` + a route entry           |
| Shared button, input, card | `packages/ui/`                                         |
| API request/response type  | **Never hand-written** — `pnpm gen:contracts`          |
| View model / form shape    | `features/[x]/types.ts`                                |
| Money or date formatter    | `packages/utils/`                                      |
| App-wide constant          | `apps/web/src/lib/constants.ts`                        |
| One-off helper             | Next to the file that uses it                          |
| Background job             | `modules/[x]/[x].jobs.ts`, registered in `apps/worker` |

## Cross-cutting

- **Auth** is Express middleware; capability checks happen in the **service**, not the route, so the worker enforces them too.
- **Domain events** go through Redis. Publishers don't know their subscribers.
- **Transactions** are owned by the service. A repository never opens one.
- **Entitlements** are resolved once per request and passed down. Never queried inside a loop.
