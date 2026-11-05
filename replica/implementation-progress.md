# Services implementation ledger

Plan: docs/superpowers/plans/2026-10-31-services.md
Design approved by user on 31 October 2026, including direct provider payments.

Ruling: execute in the existing checkout on feat/services-marketplace, preserving research files and installed dependencies. No worktree move or repeated approval is necessary for this authorized local work.
Ruling: keep catalogue/workflow tables under trades, matching the existing estate subdomain pattern; avoids creating cross-domain SQL ownership exceptions.
Ruling: do not commit, migrate a live database, or deploy during implementation.

Tasks 1–5: locally implemented and verified. See docs/services/SERVICES.md and docs/services/VERIFICATION.md. User requested local preview and continuation later. No live migration/deployment/commit. Preview uses disposable fixture data at localhost:3000/4000.

## Go BuildMart service/expert expansion —1 November2026

Tasks1–4 implemented. Fresh review findings addressed: privacy redaction with
contract-safe bounds, owner-only inactive settings, expert booking entry paths,
message polling/refresh and typed filter contract. Browser additionally revealed
React Router dropping the admin prop through a default route component import;
named shared view + default route wrapper fixed it and browser admin enquiry
status update persisted. API24passed plus schema checks; focusedweb22passed before
one additional admin-route regression test. Latest typecheck/lint/build passed.
Full web suite completed: 621 tests across89 files passed. All five plan tasks
complete locally. See docs/services/EXPERTS.md and VERIFICATION.md for evidence,
reference limits and the disposable preview. No live migrations/deployment/commit.

## Services reference replacement —1 November2026

User rejected previous custom public presentation and confirmed services/experts
only. Checkpoint saved before changes; replacement plan completed locally.
Reference directory/cards/filters/modal/profile/appointment patterns now replace
the public custom hero/catalogue/workspace entry. Existing secured persistence is
retained. UI30/API14 passed; root typecheck/lint/build passed; desktop/mobile browser
flows and independent review completed. See docs/services/REFERENCE_REBUILD.md.
No deployment/live migration/commit; exact unseen competitor behavior unverified.
