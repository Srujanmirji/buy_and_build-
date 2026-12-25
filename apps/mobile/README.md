# Buy & Build — Mobile App

The Android and iOS client. One React Native codebase, built with Expo, talking
to the same API the website uses.

**The Android and iPhone apps are released together** (decided 24 December 2026).
The store steps are in [docs/store](../../docs/store/README.md).

---

## Read these first

| File                                       | What it answers                                     |
| ------------------------------------------ | --------------------------------------------------- |
| **[AGENTS.md](AGENTS.md)**                 | Stack, commands, conventions, hard rules             |
| **[ARCHITECTURE.md](ARCHITECTURE.md)**     | Folder structure, where things go, why              |
| **[TASKS-app.md](TASKS-app.md)**           | What to build, in order                              |
| **[android/README.md](android/README.md)** | Play Console, signing, release                       |
| **[ios/README.md](ios/README.md)**         | Apple enrolment and everything deferred until later  |

Also read the repo root: [AGENTS.md](../../AGENTS.md), [ARCHITECTURE.md](../../docs/architecture/ARCHITECTURE.md),
[SECURITY.md](../../docs/engineering/SECURITY.md). The app is a client of the same backend and the
same rules apply to it.

---

## The one thing that makes this cheap

The API is contract-first. `packages/contracts/openapi.yaml` at the repo root is the single
definition of all 47 endpoints, and `pnpm gen:contracts` turns it into
TypeScript types and Zod schemas in `@buybuild/contracts`.

**The app imports that package.** It does not hand-write request or response
types. If an endpoint changes shape, the app stops compiling — which is the
entire point, and the reason a second client is affordable at all.

```ts
import type { Sku, Order } from '@buybuild/contracts/types';
import { zOrder } from '@buybuild/contracts/schemas';
```

---

## Status

Not started. This directory currently holds documentation and two empty
platform folders. Scaffolding is task 1 in [TASKS-app.md](TASKS-app.md).

## What the app cannot do yet, and why

Neither of these is an app problem — the website has them too, and both are
waiting on the client, not on code.

| Blocked                | Waiting on                    | Effect on the app                                     |
| ---------------------- | ----------------------------- | ----------------------------------------------------- |
| Live OTP SMS           | DLT sender registration       | Sign in works against the dev bypass, not a real phone |
| Taking real money      | Razorpay merchant KYC         | Checkout works on test keys only                       |

So the app can be built and tested end to end now, and can be submitted to the
Play Store only once those land. Store review takes days on its own, so the
build work is not the critical path.
