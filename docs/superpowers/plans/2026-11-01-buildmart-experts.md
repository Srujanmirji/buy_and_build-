# Go BuildMart service and expert implementation

User authorization: implement observed services/expert section, keep existing BNB design and services. Evidence: replica/buildmart/recon-2026-11-01.md and supplied recording.

## Architecture and rulings

Extend trades with professional profiles, portfolio, provider enquiries and private job messages. Expert appointments reuse capacity-protected offerings/slots/jobs with an explicit consultation niche. Remote consultations do not require a service address or physical arrival code. Session links are participant-only HTTPS links supplied by the provider; no fabricated built-in video calling. Existing private request threads remain. All work payments remain direct to provider. Existing authentication handles expert account creation; do not add another password system. Competitor public images/data stay reference-only.

## Tasks

- [x] Expand public reference archive with remaining accessible directory states and manifests; inaccessible pages remain documented.
- [x] Contracts and migrations: 23 execution types, 21 expert types, professional profiles/portfolio/reviews, enquiries, consultation booking and private session messaging/link.
- [x] Backend tests first: public privacy, ownership/admin controls, expert filters, consultation capacity/idempotency, remote lifecycle, private messages/link, enquiry review.
- [x] UI: execution/expert navigation, expert discovery with URL filters/sort/grid/list, shared profile tabs, appointment date/time/notes, provider enquiry, expert/provider workspace controls, admin enquiries.
- [x] Verify focused/API regression and web tests, lint/typecheck/build, local browser flows and fresh review. Keep uncommitted changes, no live DB migration or deployment.

## Review focus

Do not leak contact details or meeting links publicly. Do not permit price/mode tampering. Expert status cannot self-grant verification. Slots cannot oversell. Customer completion and reviews remain guarded. Invalid filters must not broaden results. Preserve original service journeys.
