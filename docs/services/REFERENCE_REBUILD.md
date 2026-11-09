# Services and experts reference replacement

User requested removal of the previous custom presentation and selected services
and experts only. Reference pages were inspected again with Replica Recon/Design/
Build: https://gobuildmart.com/service-providers and
https://gobuildmart.com/expert-advisor. The supplied recording covers profile and
appointment entry states. No source bundles, private APIs or gated accounts used.

## Current screens

- `/services`: wide photograph/text banner, compact count/range/sort strip,
  entitlement information, checkbox type/location filters with expansion/reset,
  search, horizontal professional cards, direct contact modal and profile/support.
  The23 observed construction/service types map to existing BuyNBuild slugs.
  The custom dark hero, large catalogue tiles and package/quote primary entry are
  removed from this public journey.
- `/services/experts`: same directory geometry, default two-column expert grid,
  list toggle,21 expert types, combined location filters, min/max fees, sort,
  expandable descriptions/specialties, mode chips, actual provider fee and booking.
- Profiles: professional summary and About/Services/Portfolio/Reviews tabs,
  keyboard arrow/Home/End navigation. Execution offers connect to contact reveal;
  expert offers book consultations. Duplicate About/summary blocks are removed.
- Provider enquiry opens as a native modal with name/mobile/email, cancel/submit
  and persisted receipt. Direct route opens the same modal.
- Expert registration creates a business plus the selected professional title,
  headline, specialties/languages/qualifications and consultation modes through
  existing authenticated APIs. Saved business details lock during profile retries;
  reload resumes an unfinished profile via owner-only settings. An existing
  complete profile is opened without overwriting it. Catalogue failure does not
  prevent finishing an already-saved business's profile.
- Booking uses date buttons, date-dependent time pills, optional notes and a
  separate appointment review before server submission. Site visits require the
  address; remote sessions do not. Fee/slot reservation remains server-owned.

The BuyNBuild global header/footer and other domains are unchanged. Scoped service
tokens use the reference's neutral surfaces/red controls. Photographs are existing
BuyNBuild assets; avatars use actual initials where no photo exists. No competitor
identities, photographs, reviews, fees or free-work promotions are shipped.

Work payments remain direct to providers. Meeting links remain provider-supplied,
participant-only links, not built-in video calling. Exact unseen competitor checkout,
account and cancellation behavior is unverified. This is an independently built
implementation of observed layouts and flows, not a pixel-identical offline copy.

Existing booking/contact/owner/admin persistence and old saved-job URLs remain;
removing that backend would destroy required behavior without changing the visual
replacement. No live database migration, deployment or commit was performed.

## Checkpoint and evidence

On this Windows setup, building while Vite watches the same tree can stop dev
with EBUSY on copied build assets. The production build passed; preview was
restarted afterward. Run builds and preview restarts sequentially.

Previous state: G:/BNB/checkpoints/services-before-reference-rebuild-20261101-105942.zip.
Contains78 changed/new files, a binary Git patch and SHA256 manifest; ZIP CRC passed.
Repository baseline remains70582ac on feat/services-marketplace.

- Focused services UI: **30 tests across8 files passed**. New regressions cover
  combined filters/grid default, fee correction, nested-dialog Escape, two-step
  booking, slot invalidation, expert registration and partial-save/reload recovery.
- API: **14 tests passed**, explicitly professionals, trades search and trades
  tests. Combined expert/provider type and city matching occurs before pagination.
- Root typecheck, lint and API/web builds passed. Earlier full621-web/24-API and
  schema64 evidence is historical; full suites were not rerun for this replacement.
- Fresh independent reviewer findings fixed and regression tested. React act
  warnings and the existing Turbo frontend-output warning remain.

Browser verified directory checkbox combinations (one/two results as expected),
list/grid, provider modal submission, real gated contact reveal with remaining
allowance, profile portfolio and keyboard tabs, remote date/time/review/submission,
and professional registration through the actual routes. Mobile390px directory
and profile have no horizontal overflow; desktop checked at1366/1440px.

Preview uses an outside-repository harness, disposable PGlite, fictional accounts,
six sample experts plus browser-created fixtures, four service providers and local
pincode fixtures. It binds API4000 to loopback and serves web3000. Fake login
`/v1/__test/login/customer` opens services. Never ship this harness or its auth.

Screenshots: G:/BNB/reference-experts-final.png, reference-services-desktop.png,
reference-experts-mobile.png and reference-booking-review.png. Logs are
G:/BNB/reference-ui-last.log, reference-api-green.log, reference-typecheck-last.log,
reference-lint-presentation.log and reference-build-presentation.log.
