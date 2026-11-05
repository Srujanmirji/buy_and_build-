# Services reference replacement

Goal: replace the rejected custom services/expert presentation with the observed
Go BuildMart website layouts and interactions. User explicitly selected services
and experts only; this is execution of that direction, not another expansion.

Reference: public service-providers and expert-advisor pages re-observed today,
archived screenshots and supplied profile/appointment recording. Keep BuyNBuild
identity, its own images/provider records and direct provider payments. Other
domains and the global header/footer are unchanged. Login-gated reference states
are covered only where the recording supplies evidence.

Checkpoint: G:/BNB/checkpoints/services-before-reference-rebuild-20261101-105942.zip
(78 files plus binary diff and SHA256 manifest; ZIP CRC passed).

The obsolete customer presentation is removed, including the dark promotional
hero, large catalogue/chips, package-led execution CTA and prominent workspace
navigation. Existing secured data primitives remain behind the replacement;
deleting them would remove booking persistence without improving reference parity.
No new backend workflow is invented. Existing saved-job URLs remain valid.

- [x] Test reference interactions: checkbox type/location filters, grid default,
  inline expansion, connect confirmation, enquiry modal and appointment review.
- [x] Replace directories with shared reference layout and scoped design tokens:
  photo banner, results/sort bar, filters, search, compact cards and pagination.
- [x] Replace public profiles with summary and About/Services/Portfolio/Reviews;
  execution services connect, experts book; remove duplicate About blocks.
- [x] Replace provider enquiry page with reusable accessible dialog, and booking
  form with date/time pills followed by direct-payment appointment review.
- [x] Verify API multi-filter matching before pagination, service UI regressions,
  typecheck/lint/build and browser at1440/390. Update reference parity evidence.

Review focus: no fake free-work promise, no fabricated provider fees/ratings,
no public contact leakage, no checkboxes that silently discard earlier selections,
no unsupported appointment/payment claims, no changes outside services scope.
