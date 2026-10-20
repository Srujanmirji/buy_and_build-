# Buy & Build — API Contracts Status

## Status

- **Backend OpenApi Specification**: Pending (`packages/contracts/openapi.yaml` not present in current workspace).
- **`packages/contracts`**: Recorded as PENDING. Hand-written fake contracts are strictly prohibited.
- **`packages/sdk`**: Recorded as PENDING. Fake SDK modules and mock API clients are strictly prohibited.

## Guidelines for Contract Integration

- Once real backend contracts are generated from `packages/contracts/openapi.yaml`, `packages/contracts` will export auto-generated Zod schemas and TypeScript types.
- Feature modules will import types exclusively from `packages/contracts`.
- No hand-written request/response DTOs or mock endpoints are permitted.
