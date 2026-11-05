# Services reconnaissance

Date: 31 October 2026. Target: BuyNBuild website services, preserving its design.
Method: Replica Recon plus REA evidence/limitations workflow. No APK, signed-in
Android session, private API, source bundle or competitor database was inspected.

## Sources and confidence

| Source | Evidence | Limit |
| --- | --- | --- |
| https://play.google.com/store/apps/details?id=com.buildmart.buyer | Primary listing: civil contractors, electricians, plumbers, excavation and fabrication; construction ecosystem | Marketing claims, not exercised booking flows |
| https://gobuildmart.com/ | Primary website: services, advisors, location, provider entry | Services/advisor pages returned mostly navigation in text extraction |
| https://play.google.com/store/apps/details?id=com.kaamate.app | Primary listing: nearby approved workers, multiple skills, service range, requests, chat, arrival code, job statuses, direct payment, reviews | Signed-in behavior not observed |
| https://kaamate.in/ | Primary website confirms customer/worker journeys | No real request submitted |
| https://play.google.com/store/apps/details?id=com.bookmymitra.b2c_hybrid_app | App identified; listing fetch failed | Not counted as directly observed |
| https://bookmymitra.com/book/appliances-repair | Public appliance selection: AC, purifier, washing machine, fridge, mixer, TV, inverter, geyser, solar heater, dishwasher, chimney | No booking submitted |
| https://bookmymitra.com/book/bathroom-cleaning-gadag | Public package/quantity selection, inclusions, location limits, booking stages | Its prices, provider network and descriptions are not BuyNBuild inventory |
| https://chrome-stats.com/d/com.bookmymitra.b2c_hybrid_app | Secondary copy of app description: maid, cleaning, repairs, healthcare and scheduling | Secondary evidence only |
| https://play.google.com/store/apps/details?id=com.sq.yrd.squareyards | Primary listing describes locality search, filters, shortlisting and enquiry management | Actual visual layout and signed-in flows not yet verified; screenshot retrieval attempted |

## Confirmed BuyNBuild scope

User explicitly selected all three: expanded directory/contact reveal, service
requests/provider quotes, full booking and niche-specific job status. Go BuildMart
is the primary product reference. Square Yards is a UX reference, not a replacement
brand or design system. This supersedes old services-discovery-only scope.

## Current implementation

`trades.serviceCategory` accepts architects, plumbers, electricians and contractors.
`ServicesPage.tsx` displays 20 tiles, including categories the API cannot accept.
Provider cards, own business submission, public search and contact reveal exist.
There is no service request, quote, appointment, service-job lifecycle or review
write path. Existing components, URL filters, session, contact gating and location
picker can be reused.

## Proposed screens and flows (not observed competitor screens)

S01 service discovery; S02 category/subservice results; S03 provider profile;
S04 request brief; S05 quotes and comparison; S06 package/date/address booking;
S07 booking confirmation; S08 customer job timeline; S09 provider work inbox;
S10 provider quote/job management; S11 completion/review; S12 admin catalogue and disputes.

F01 S01 → S02 → S03 → authenticated contact reveal.
F02 S02/S03 → S04 → S05 → quote acceptance → S07 → S08.
F03 S02 → S06 → S07 → provider acceptance → S08 → S11.
F04 provider S09 → S10 → customer-approved work progression → completion.
F05 admin S12 manages service availability, moderation and disputes.

Click counts, actual mobile empty/error states, cancellation behavior and runtime
parity remain unknown; do not invent them from store descriptions.

## Tool status

Eleven Replica skills installed in `C:/Users/SATVIK/.codex/skills/replica-*`.
REA workflow installed in `C:/Users/SATVIK/.codex/skills/reverse-engineer-anything`.
REA CLI 6.8.0 acquired at `G:/BNB/tools/rea-cli`, lifecycle scripts disabled.
Its setup dry-run returned `needs_human`: Node v26.7.0 is unsupported; required
versions are ^22.23.4, ^24.22.1 or >=26.12.1. No MCP configuration was changed.
No native analysis provider is configured. CLI installation is not working Android
analysis, and the workflow skill does not add MCP tools to this running chat.

## Import boundaries

Build original feature behavior, generic service taxonomy and original copy.
Do not import competitor customers/providers, personal data, photos, logos,
ratings, prices, claims of verification or private service APIs. Such records
would not establish that anyone offers those services through BuyNBuild.

Size: large multi-domain feature, 12 proposed screens and 5 flows. Hardest parts:
race-safe quote acceptance, booking availability/status authorization, privacy and
notification delivery. A full parity claim is not supported by current evidence.
