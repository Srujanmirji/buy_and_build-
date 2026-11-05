# Expert advisory and professional services

Updated1 November2026: the user rejected the custom presentation below and
requested a services/experts-only replacement following Go BuildMart's website.
The replacement removes the dark hero/catalogue-led entry and workspace navigation
from the public directory. See REFERENCE_REBUILD.md for current UI and verification.
Existing secured data/workflow primitives remain available behind the new screens.

Implemented locally on1 November2026 from the user-supplied Go BuildMart recording
and public services/expert/onboarding screens. The existing BuyNBuild shell,
colours, typography, shared components, provider/contact flows and service jobs
are retained. Materials, property, finance and logistics were not expanded.

## Customer journeys

- `/services`: execution directory with URL-backed category/location/search,
  rating/experience/latest sorting and pagination. The existing service catalogue
  remains; eight missing execution categories supplement the original categories.
- `/services/experts`: separate expert directory with21 expert types, location,
  search/specializations, minimum/maximum consultation fee, latest/rating/fee sorting,
  grid/list and pagination. Fees come from active provider consultation offerings.
  No fee is invented for an expert without an offer; unrated experts say Not rated.
- `/services/:providerCode` and `/services/experts/:providerCode`: existing public
  provider information/contact gating plus About, Services, Portfolio and Reviews
  tabs. Specializations, languages and credentials are provider-entered. Reviews
  are only from completed BuyNBuild jobs, not imported competitor reviews.
- `/services/experts/:providerCode/book`: choose a published consultation, mode,
  future date/time and optional notes. Site visits additionally require a covered
  pincode/address. Remote video/chat appointments require no physical address and
  do not use an arrival code. Server recomputes the fee and reserves slot capacity.
- `/services/workspace`: customer/provider consultation requests, acceptance,
  scheduling, session start, completion, direct-payment acknowledgements and reviews.
  Consultations can start from15 minutes before their scheduled time until the end.
  Physical service jobs keep their existing niche-specific lifecycle.
- `/services/become-a-provider`: name, phone and email enquiry with receipt state;
  this does not auto-publish a business or grant verification.

## Provider and administration

Experts register using the existing BuyNBuild account/onboarding and list an
Expert advisory business. Their workspace then manages professional headline,
expert types, specializations, qualifications/languages, supported consultation
modes, discovery visibility and portfolio projects. Existing package/availability
forms manage consultation offers and actual date/time capacity. Owner-only settings
preserve inactive profiles; public settings never reveal private contact details.

A portfolio project includes title, description, HTTPS image URL, category, year
and city; projects can be removed by their owner. Use the professional's own images.
Reference Go BuildMart photographs are never shipped in BuyNBuild.

Booked participants have private job messages with a refresh control and visible-tab
polling every10 seconds. A provider can share an HTTPS meeting link for an active
video consultation. The link is only returned by the participant session endpoint;
it is absent from public profiles, catalogue, notifications and admin job DTOs.
Video is via the provider's meeting room, not a new built-in WebRTC/media service.
No actual external video room was joined in local testing.

`/admin/services` manages enquiries and retains the catalogue, provider verification,
job history and dispute controls. Enquiry status changes require admin permission
and a reason. Contact fields appear only in that authenticated admin enquiry view.
The public enquiry endpoint has bounded per-IP request throttling and prevents
duplicate submissions for the same phone number. Expert profiles cannot set their
own verified status; the existing reviewed-provider controls remain authoritative.

## Payment and implementation boundaries

All service/consultation work payments remain directly between customer and
provider. The reference's paid checkout and promotional free-connect claims were
not imported. Existing BuyNBuild contact entitlements continue through the existing
reveal endpoint. No card, bank or wallet payment is taken by these new flows.

The relational tables remain in trades. `0040_serious_ben_parker.sql` adds profiles,
portfolio, private enquiries/job messages/meeting links and seeds the missing
execution categories plus21 consultation definitions. Existing category slugs and
providers remain. The migration was verified on disposable PGlite databases only;
it has not been applied to a live environment. OpenAPI owns all new DTOs/inputs,
and generated TypeScript/Zod were regenerated through the existing command.

The user recording shows profile/portfolio and the appointment screen but does
not show a completed payment, consultation or cancellation. The completed booking,
job and private-session behavior above is BuyNBuild's tested implementation,
not a claim of unseen Go BuildMart internal behavior or source-code parity.

## Reference archive

`G:/BNB/Go-BuildMart-services-reference-2026-11-01.zip` contains79 captured files,
including public expanded expert descriptions/tags, public directory text/HTML,
onboarding/registration forms, screenshots,19 observed images and recording frames.
Source and SHA256/ZIP CRC manifests are included. Public service cards were limited
to the10 rendered of40 advertised records; expert cards rendered6 records. Gated
pages were not bypassed. This is a reference archive, not a complete offline app or
Go BuildMart backend/provider database. It stays outside the application source.

REA instructions are installed, but actual Android analysis remains unavailable
on the configured runtime. Browser and supplied-video observations were used with
Replica recon. See replica/buildmart/recon-2026-11-01.md for exact evidence limits.
