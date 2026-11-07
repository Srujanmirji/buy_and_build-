# Professional onboarding implementation

User requested reference-informed onboarding for both service providers and expert advisors, retaining BuyNBuild's design.

Reference observations: Go BuildMart's provider entry collects name, phone and email. Its expert account registration collects name, email, mobile, title, region and password before OTP. Justdial's public Free Listing page describes account creation, business details and categories; authenticated later screens were not inspected or submitted.

Implement in the existing listing route, using BuyNBuild account authentication rather than a second account system. Steps: business/role/trade; service area; professional details; review and confirmation. Provider profiles use the existing profile endpoint as experts do. Expertise includes all supported roles, specializations, languages, qualifications and consultation modes. Drafts are bounded, scoped to the signed-in account and kept in sessionStorage. Existing listings resume profile completion. A successful business save is retained across profile retry, avoiding duplicate creation. Completion links to the real profile and workspace, where portfolio upload and package/slot management already exist.

No new dependency, password database, KYC claim, payment processor, price or public contact field. Server auth and profile ownership checks stay authoritative. Verification remains a separate review.

Design: existing Manrope typography, BuyNBuild primary/accent and surface tokens. Desktop uses a quiet step guide beside one form panel; mobile places a compact step strip above the form. Public preview, explicit confirmation, clear validation and keyboard focus accompany steps. No competitor branding or invented business metrics.

- [x] Inspect public reference entries and attempt REA scenario evidence.
- [x] Build guided provider/expert onboarding with validation, drafts, resume, review and completion.
- [x] Wire provider and expert directory entry routes.
- [x] Test successful journeys, invalid fields, draft recovery, existing profiles, failed saves, authentication and unavailable catalogue.
- [x] Run frontend type generation/type checking, focused tests, lint and browser verification.

Verification: 37 services frontend tests passed, including eight guided onboarding tests. After final changes, the 11 onboarding/discovery tests passed again. Frontend route generation and type checking passed; repository pnpm lint passed. Browser checked at desktop and 390px width with no horizontal overflow; a synthetic expert was created through all four steps against the actual API routes and isolated PGlite database, reaching the success receipt. No production database or competitor form submission was used.

Local preview runs at http://localhost:3002 with the existing isolated preview API on 4000. The application itself uses the existing account sign-in flow. New taxonomy categories in a real deployment require migration 0049, following the services branch's interest migration. Production deployment and database migration were not performed.

Header delivery: integrated origin/feat/services-marketplace at d46c8df, preserving its directory redesign, interest system, plans and business dashboard. The completed onboarding replaces the earlier listing entry; its ancillary tap-listing components remain available. A compact Join as a professional menu immediately after Services links to both onboarding routes, with direct links in the mobile menu. Verified header routes, desktop fit at 1280px, 45 services/header tests, 19 database integration tests, frontend type checking and repository lint.
