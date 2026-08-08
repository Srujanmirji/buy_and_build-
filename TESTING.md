# Buy & Build — Testing Strategy & Guidelines

## Test Framework Stack

- **Runner**: Vitest
- **DOM Rendering & Utilities**: React Testing Library + `@testing-library/jest-dom`
- **Environment**: jsdom

## Testing Principles

- Test **behavior**, not implementation details.
- No superficial snapshot-only testing.
- Validate accessibility landmarks, ARIA roles, and screen-reader status live-regions.
- Ensure zero unhandled console errors or missing prop errors during test runs.

## Commands

```bash
pnpm test          # Run all tests via Turborepo
pnpm --filter web test # Run web application tests directly
```
