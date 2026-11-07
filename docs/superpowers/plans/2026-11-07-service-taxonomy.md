# Service taxonomy implementation plan

Goal: implement the accepted audit in memory/SERVICES_AUDIT_2026-11-07.md while preserving the existing design and stable provider IDs.

- [x] Add missing earthing, demolition and construction machinery categories/quote definitions through a generated custom data migration. Reuse existing clean_full_home, clean_bathroom, clean_sofa and clean_tank definitions rather than duplicating them.
- [x] Normalize equivalent legacy filter labels through shared aliases. Match structured service offerings in provider search for service-specific filters; retain old filter URLs.
- [x] Expose new services in niche filters. Show all contract-defined expert roles separately from specializations, retaining URL filters.
- [x] Group registration trades by catalogue niche so new migrated categories are selectable without duplicated frontend data.
- [x] Verify canonical aliases, missing services, expert filtering and onboarding with focused tests; run lint and type checks. Do not apply migrations to production or merge the separate directory redesign branch.

Implementation follows the existing React/Express/Drizzle architecture. Existing local R2 changes are preserved. No new dependency is required.

Verification: 15 PGlite integration tests passed; focused frontend suites passed; frontend/backend type checks and repository lint passed. Node 26 frontend tests require NODE_OPTIONS=--no-experimental-webstorage in this Windows environment. The local migration generator and backend tests ran outside the sandbox because the sandbox blocks Windows user lookup.

Migration 0049 is generated and tested against temporary databases. It follows the services branch's 0048 interest migration. apps/api/.env is absent, so it has not been applied to a production database. The real API must run db:migrate with its configured database before new registration categories appear.
