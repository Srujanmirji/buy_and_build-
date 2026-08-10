# Buy & Build — Frontend Architecture

## Workspace Structure

Monorepo powered by `pnpm` workspaces and `Turborepo`.

```
/
├── frontend/                   # React 19 + Vite web application
│   ├── src/
│   │   ├── app/             # Application infrastructure (App, ErrorBoundary, Fallbacks)
│   │   ├── routes/          # Centralized router definition
│   │   ├── styles/          # Global styles, Tailwind directives, CSS variables
│   │   └── test/            # Vitest + React Testing Library test setup & foundation tests
├── packages/
│   ├── config/              # Base TypeScript & ESLint configurations
│   ├── ui/                  # Reusable UI primitives (e.g. Button.tsx)
│   ├── contracts/           # PENDING: Backend contract types (generated from openapi.yaml)
│   └── sdk/                 # PENDING: Typed API client infrastructure
└── stitch_buy_build_design_system/ # Design reference assets (outside app source code)
```

## Architectural Conventions

- **Feature-first organization**: Domain screens will live in feature folders (`frontend/src/features/[feature]/`) when introduced in later tasks.
- **Naming Conventions**: Components use `PascalCase.tsx`, non-component files use `kebab-case.ts`.
- **No Barrel Files**: Avoid `index.ts` re-exports to preserve tree-shaking.
- **State Management**:
  - Filters, search, and pagination live strictly in the **URL**.
  - Server state via query hooks (when SDK is active).
  - Transient UI state using local React state or focused stores.
- **Contact Gating Security**: Locked phone numbers must never be included in listing props or rendered client-side. Contact reveal is an explicit server action.
