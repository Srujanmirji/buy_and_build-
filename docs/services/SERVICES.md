# BuyNBuild services

User approved all three flows on 31 October 2026, with direct provider payments.
The existing website shell, fonts, colours and shared components are retained.
Go BuildMart is the main functional reference; research provenance and limits are
in `replica/services-recon.md`. No competitor inventory, providers, prices or private APIs
were imported. Android runtime parity has not been verified.

## Pages

- `/services`: expanded directory, contact reveal and grouped service catalogue.
- `/services/:providerCode`: provider profile, existing contact reveal and provider-selected request/package entry.
- `/services/request`: signed-in brief/recipient selection, or provider package, quantity and slot selection.
- `/services/workspace`: customer requests, comparable quotes, private threads/attachments, bookings and reviews; provider quotes, packages, capacity and job actions.
- `/admin/services`: catalogue creation/visibility, provider publication/verification review, job history and dispute resolution.

The catalogue seeds 28 categories and 44 generic definitions. Actual business
listings, package prices, pincodes, capacity and times come from BuyNBuild
providers. An empty category does not manufacture matching professionals.

## Workflows

Directory contact access continues through the existing authenticated reveal
endpoint and membership rules. Public provider payloads carry no locked phone.

A customer chooses up to five published businesses in the service category and
submits a private request. Invited providers can quote and revise scope,
exclusions, materials responsibility, integer-paise total and expiry. Customer
acceptance locks the request and freezes the winning quote into one job.
Superseded/expired quotes cannot win; retries use an idempotency key.

Providers create packages with a unit, inclusions, price, coverage and dated
capacity slots. Booking recomputes price and reserves capacity transactionally.
Cancellation/rejection releases capacity. Quoted appointments and subsequent
recurring visits require future start/end times and provider overlap checks.

Visit jobs use accepted → scheduled → on_the_way → arrived → customer arrival
code → in_progress → completion_pending → customer completed. Repair work adds
inspection, optional customer-approved revised terms, repairing and testing.
Construction adds site visit, planning, milestone work, customer milestone approval
and provider completion request. Recurring work schedules each next visit
explicitly, rotates the arrival code and records dates in the job history;
there is no automatic subscription or auto-debit.

Customers can dispute active work. An admin records a reason and either resumes
the previous stage or cancels the job. Only the customer confirms completion and
can leave one completed-job review. Job event rows cannot be updated/deleted.

## Payments and privacy

Payment is direct to the provider. After completion, a customer may report paying
and the provider may acknowledge receipt. These states do not charge, settle,
refund, escrow or protect money through BuyNBuild. Existing material/subscription
billing remains separate.

Exact request addresses are withheld from providers until acceptance; job
participants then receive the service address. Arrival codes are customer-only,
with five-attempt lockouts. Notifications contain generic updates and workspace
links. Request messages are private per invited provider. Attachments use a
separate private storage namespace, authenticated participant/admin reads,
no-store, download disposition, allowed file types, 8 MB and five-file limits.

## Integration and operation

The Express services router is mounted at `/v1/services`. OpenAPI owns request and
response types; regenerate with `pnpm gen:contracts`. Tables belong to `trades`.
Notifications use the existing transactional notification/outbox service.

Migrations `0036`–`0039` preserve the old four provider-category slugs while adding
the FK catalogue, workflow tables, notification kind, appointments, dispute state
and immutable event history. They have been tested on disposable PGlite databases.
They have **not** been applied to a configured development or production database.
Use the existing reviewed deployment/migration process before enabling the feature
against real data. Production PostgreSQL connectivity, live OTP and push delivery
were not exercised during local implementation.

Web flows are implemented here; the native app's existing API types remain
compatible, but no new native services screens were added in this website task.

## Expert expansion —1 November2026

Provider/expert discovery, professional profile tabs/portfolio, consultation
appointments, private session messages/meeting links, provider enquiry and admin
review are implemented. See EXPERTS.md for the routes, data model and operational
limits. Migration0040 is local only. Existing services/direct-provider payments
remain. Go BuildMart reference captures are reference-only, not app inventory.
