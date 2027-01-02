# Buy & Build

A marketplace for people building or renovating in Indian cities — properties, verified tradespeople, and construction materials in one place.

**Stack:** Node.js + Express · PostgreSQL · Redis · React (Vite) · React Native · Railway

---

## Context files

Read these before writing any code. They exist so agents stop asking what the data model is, and stop inventing features nobody asked for.

| File                                                                       | What it answers                                             | Status         |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------- |
| **[docs/product/PRD.md](docs/product/PRD.md)**                             | What we're building and — more importantly — what we're not | ✅             |
| **apps/api/src/modules**                                                   | Drizzle data model. Source of truth for database migrations | ✅             |
| **[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)** | Folder structure, layer boundaries, where things go         | ✅             |
| **AGENTS.md**                                                              | Stack, commands, conventions, hard rules                    | ✅             |
| **[docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md)**       | Why things are the way they are. Stops "helpful" undoing    | ✅             |
| **[docs/product/TASKS.md](docs/product/TASKS.md)**                         | Current work, broken down                                   | ⬜ ongoing     |
| **[apps/mobile/README.md](apps/mobile/README.md)**                         | The Android and iOS app — stack, structure, what is blocked | ⬜ not started |
| **.env.example**                                                           | Required environment variables                              | ⬜             |

`CLAUDE.md` holds one line that imports `AGENTS.md` — Claude Code and Codex read different filenames, same rules.

## Order things were decided

Data shape before screens, always. Drizzle schemas define the database model, and `packages/contracts/openapi.yaml` defines the public API. Types in `packages/contracts` are generated from the spec — never hand-written.

```
Drizzle schemas → migrations → packages/contracts/openapi.yaml → packages/contracts → api + web + mobile
```

Change the schema, regenerate, and every mismatch surfaces as a compile error instead of a production bug. This is the whole reason three different AI tools can work on this repo without inventing three different field names.

## The gold standard files

- Backend: `apps/api/src/modules/estate/listings/listings.service.ts`
- Frontend: `packages/ui/src/Button.tsx`

Written by hand, deliberately, in exactly the style the rest of the codebase should follow. AGENTS.md points at them. An agent matches one real example far more reliably than twenty lines of written style rules.

If you change how services or React components should look, change those files first.

## Getting started

Secrets live in Doppler, never in git or chat. Ask for an invite, then:

```bash
brew install dopplerhq/cli/doppler
doppler login
doppler setup             # once, from the repo root; reads doppler.yaml
pnpm install
pnpm env:pull             # writes apps/api/.env and apps/web/.env

# Your own database. Never production: the API and db:migrate refuse a remote
# host outside Railway unless ALLOW_REMOTE_DATA names it.
brew install postgresql@18 && brew services start postgresql@18
createdb buybuild         # DATABASE_URL=postgresql://localhost:5432/buybuild
# Check that apps/api/.env has that localhost DATABASE_URL before the next two
# commands. Never put a production value in the Doppler dev config.
pnpm db:migrate
pnpm dev
```

Re-run `pnpm env:pull` whenever a secret changes. It overwrites both `.env`
files. Add or change a variable in Doppler (projects `bnb-api`, `bnb-web`) and
in the matching `.env.example`, so the template keeps listing every key.

## Keeping these useful

- **Short beats complete.** A sharp AGENTS.md beats a thorough one. Long context buries what matters.
- **Update as you go.** A stale architecture doc is worse than none — the agent will follow it confidently in the wrong direction.
- **Write a DECISIONS entry** when you make a call someone might reasonably undo. Especially the ones that look like mistakes: denormalized columns, dual ID schemes, anything an agent would "fix".
