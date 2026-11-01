# BuyNBuild services expansion — approved design

Status: approved by the user on 31 October 2026; local implementation and verification underway.
User confirmed directory/contact reveal + requests/quotes + bookings/job status.

## Intent and constraints

Bring construction execution, home repair and maintenance services into one
BuyNBuild journey. Go BuildMart leads the construction scope; KaaMate informs
worker discovery and job progress; BookMyMitra informs package and slot selection;
Square Yards informs locality/filter/shortlist interaction research.
Preserve current website shell, typography, colors, shared UI and responsive rules.
Do not claim unobserved visual parity with the Android references.

## Approaches

1. Directory only: simplest, but does not satisfy the user's selected scope.
2. Separate booking products per niche: flexible but duplicates accounts, quotes,
   statuses and privacy checks.
3. One services domain with configurable fulfillment modes: directory, quoted work
   and scheduled package. Recommended implementation for the user's all-three choice.

The user chose all three customer capabilities. Approach 3 is the implementation
approved architecture, confirmed by the user before implementation.

## Catalogue and import

Replace the four-value trade category enum with an editable, FK-backed catalogue,
preserving existing slugs and provider records. Categories → service definitions
→ optional packages/variants. Each service declares allowed fulfillment modes,
required brief fields, unit, slot behavior and job milestones.

Proposed groups, populated with original generic descriptions:

- Construction: civil contracts, architecture/design, masonry, excavation,
  fabrication, carpentry, electrical, plumbing, painting, waterproofing, interiors,
  flooring/tiling, doors/windows, solar, CCTV, equipment hire and transport.
- Repairs: AC, refrigerator, washing machine, purifier, TV, geyser, mixer,
  inverter/UPS, chimney, dishwasher and solar water heater.
- Home care: full-home, kitchen, bathroom, sofa and tank cleaning; pest control,
  gardening, maid/cooking help and moving/packing.
- Other observed niches: beauty, tutoring, vehicle services, events and home
  diagnostics remain catalogue candidates. They require niche-specific briefs,
  onboarding and operational readiness before becoming bookable.

Import generic categories/service definitions as a reviewable, idempotent seed.
Do not activate offers, prices, availability or verification without a real
BuyNBuild provider/admin supplying them. Preserve provenance in research notes.

## Customer experience

- `/services`: existing design, location/search, grouped category navigation,
  meaningful filters, actual provider counts and clear empty states.
- Category pages: subservices and eligible providers; URL-backed location, query,
  category, mode, availability and verification filters.
- Provider page: real skills, coverage, portfolio, offerings and supported actions.
  Keep authenticated contact reveal, with no locked phone in public payloads.
- Request flow: service-specific brief, locality, timing and optional attachments;
  private address only when needed. Customer chooses recipients; no unsolicited
  mass broadcast or fabricated provider match.
- Quotes: scope, exclusions, materials responsibility, price in integer paise,
  expiry and proposed schedule. Compare on equal fields. Acceptance freezes terms
  and creates one booking atomically; expired/withdrawn/superseded quotes cannot win.
- Packages: provider-owned price/unit/inclusions, quantity and available date/time;
  server recomputes totals and checks serviceability and capacity before reserving.
- Account: own requests, quotes, upcoming/past jobs, status timeline and support.
  Private request messages can be attached to jobs/requests; phone data stays gated.

## Niche-specific lifecycle

Common states: requested → accepted → scheduled → in_progress → completion_pending
→ completed; cancellation/rejection are explicit guarded transitions.

- Home visit: scheduled → on_the_way → arrived → customer arrival-code confirmation
  → in_progress → completion_pending → completed.
- Construction project: accepted scope → site_visit/planning → milestone work
  → milestone review → completion; do not force short appointment semantics.
- Repair: inspection → revised quote if needed → customer approval → repair
  → testing → completion. Added work never silently changes accepted price.
- Recurring home help: selected occurrences and per-visit status; no invented
  perpetual subscription or auto-debit.

Codes stay out of provider lists, notifications and logs. Customer acknowledges
completion or disputes it; a provider cannot grant their own customer review.

## Provider and admin

Provider workspace: skills/coverage, package offers, calendar/capacity, incoming
requests, quote revision, job actions and customer-safe updates. Enforce permissions
server-side. Approval and availability have operational meaning before using badges.

Admin: catalogue/package moderation, provider review, request/job support,
cancellation/dispute reasons and append-only audit history. Existing admin layout
and support infrastructure are reused.

## Data and API

Keep Express/Drizzle/PostgreSQL and the existing React Router site. No new app
framework, backend vendor or UI dependency is proposed.

Domain-owned tables: service_categories, service_definitions, provider_services,
service_packages, service_requests, request_recipients, service_quotes,
service_bookings, booking_events, availability_slots, request_messages,
service_reviews. Reuse identity, storage and transactional notifications through
service interfaces. Address/attachments/messages have explicit ownership rules.

Contract-first: update OpenAPI, regenerate types/schemas, implement service/repository
rules and then web consumers. Existing mobile category consumers must remain
compatible even though this task targets the website.

Bookings/quotes use transactions, row locks/unique constraints and idempotency
keys to prevent double acceptance and oversubscribed slots. Status history records
actor and server timestamp. Reviews require a completed eligible booking.

## Commercial assumptions needing confirmation

Proposal: start with direct provider payment and an honest payment-status record;
do not equate a customer/provider payment claim with a settled platform payment.
No invented service prices, commission, escrow, refunds or cancellation penalties.
If BuyNBuild must collect service payments, scope captured-payment webhooks,
refund/cancellation policy and payouts explicitly before charging real money.

## Delivery and acceptance

Deliver vertical slices: catalogue/discovery → requests/quotes → bookings/status
→ provider/admin operations → reviews/messages/notification delivery. These are
stages of one full-scope implementation, not a reduction to directory-only work.

Tests cover preserved data during migration, category consistency, contact privacy,
serviceability, quote acceptance races, capacity races, IDOR, actor-specific state
transitions, revised-price consent and review eligibility. Every list/form has
loading, empty, error and successful states; keyboard access and mobile layouts
are verified in browser. Run focused tests, lint, typecheck and builds.

Existing PRD and decision entries will be updated with the approved scope. No live
migration, deployment, competitor import or real payment is part of design review.
