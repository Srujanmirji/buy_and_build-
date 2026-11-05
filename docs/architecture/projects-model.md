# Projects and builders: data model (draft for sign-off)

Status: **signed off 2026-11-04, being built.** Drafted 2026-10-31. Nothing here has been migrated. The migration
runs against the production database (`apps/api/.env`), so it needs an explicit yes first.

## Why

The redesign ships three places that say "not available yet" because no data exists: the New
Projects menu, the Projects search tab and `/properties/projects`. Today a builder can only post
single listings, typing a project name as free text in `listings.project_name`.

## What already exists (reused, not duplicated)

- `estate.listings` already has `project_name`, `latitude`/`longitude` and
  `relationship = 'developer_rep'`.
- `identity.agent_type` already has `developer_representative` and `builder_representative`.
  Builders sign up through the existing agent onboarding and approval.
- Admin review queue, photo storage, the reveal flow (`POST /leads/reveal`) and paise money rules.

## Tables (all in the `estate` schema; FKs to `identity.users` only)

### `estate.builders`

| column                  | type                  | notes                                             |
| ----------------------- | --------------------- | ------------------------------------------------- |
| id                      | uuid pk               |                                                   |
| slug                    | text unique           | `/properties/builders/:slug`                      |
| name                    | text not null         |                                                   |
| description             | text default ''       |                                                   |
| logo_url                | text null             | uploaded, never scraped                           |
| established_year        | smallint null         | check 1900–current year                           |
| website                 | text null             | http(s) only, validated                           |
| managed_by_user_id      | uuid → identity.users | the approved builder-rep account                  |
| is_verified             | boolean default false | set by admin after seeing a registration document |
| created_at / updated_at | timestamptz           |                                                   |

No phone or email column. Contact goes through the poster's account and the reveal flow, the
same as listings, so a builder's number can never land in a public payload.

### `estate.projects`

| column                               | type                    | notes                                                                |
| ------------------------------------ | ----------------------- | -------------------------------------------------------------------- |
| id                                   | uuid pk                 |                                                                      |
| project_code                         | text unique             | `PRJ-2026-000123`, like `listing_code`                               |
| builder_id                           | uuid → builders         |                                                                      |
| posted_by_user_id                    | uuid → identity.users   |                                                                      |
| status                               | enum `project_status`   | draft, pending_review, published, changes_required, paused, archived |
| construction_status                  | enum                    | upcoming, under_construction, ready                                  |
| name, description                    | text                    |                                                                      |
| launch_date, possession_date         | date null               | shown only when given; never guessed                                 |
| locality_public, city, state         | text not null           | same rules as listings                                               |
| pincode                              | text → geo.pincodes     |                                                                      |
| latitude, longitude                  | double null             | same checks as listings; enables a real map                          |
| land_area_sqft                       | integer null            |                                                                      |
| tower_count, total_units             | smallint / integer null |                                                                      |
| amenities                            | text[] default '{}'     | same vocabulary as listings                                          |
| rera_number, rera_state              | text null               |                                                                      |
| rera_verified_at                     | timestamptz null        | badge shows **only** when an admin has checked it                    |
| published_at, created_at, updated_at | timestamptz             |                                                                      |

Indexes: partial `(city, published_at desc) where status = 'published'`; `(builder_id)`;
`(latitude, longitude)` to match listings. If nearby-places queries land, both tables get a
GiST index together (AGENTS.md: a missing one turns 8 ms into 2 s).

### `estate.project_configurations` (the unit mix)

| column                               | type                          | notes                      |
| ------------------------------------ | ----------------------------- | -------------------------- |
| id                                   | uuid pk                       |                            |
| project_id                           | uuid → projects, cascade      |                            |
| property_type                        | existing `property_type` enum | apartment, villa, plot…    |
| bedrooms                             | smallint null                 | 0 = 1 RK, same as listings |
| carpet_area_sqft, built_up_area_sqft | integer null                  |                            |
| price_from_paise                     | bigint null                   | integer paise, check > 0   |
| price_to_paise                       | bigint null                   | check ≥ price_from         |
| floor_plan_media_id                  | uuid → project_media null     |                            |

The project's price range and BHK list are computed on read from these rows and never stored
twice. The search query batches them per page, with no N+1 queries.

### `estate.project_media`

`id, project_id, kind (photo | floor_plan | master_plan | brochure), url, sort_order, is_cover,
created_at`. Same upload path and limits as listing photos. Brochures are PDF only.

### Change to an existing table

`estate.listings.project_id uuid null → projects`. It's additive and nullable, with no
backfill. A builder's unit listings and resale listings can then point at their project, and
the project page shows "Units listed in this project". `project_name` stays for listings that
have no project row.

## API (OpenAPI first, then `pnpm gen:contracts`)

- `GET /v1/projects/search`: city, q, construction_status, bedrooms, budget (paise), builder,
  sort (recent | price), limit/offset. Published only. No contact fields.
- `GET /v1/projects/public/:projectCode`: project, configurations, media, builder summary, and
  the codes of linked live listings.
- `GET /v1/builders/public/:slug`: builder plus their published projects.
- Builder rep (approved agent with a builder/developer agent type): create and edit a draft,
  configurations, media, submit for review.
- Admin: review queue (approve, request changes, reject), verify RERA, verify builder.
- Enquiry: reuse `POST /leads/reveal` with a `projectCode` target. Gating rules are unchanged:
  locked contact has no phone field in its type.

## Web

- `/properties/projects`: real list with filters (replaces the honest page).
- `/properties/projects/:code`: gallery, unit mix table, amenities, map (it has coordinates),
  RERA (only if verified), builder card, linked listings, enquiry panel.
- `/properties/builders/:slug`.
- The "New Launch" tab and New Projects menu switch from under-construction listings to
  projects with `construction_status in ('upcoming', 'under_construction')`.

## Migration

One additive migration: 4 new tables, 2 enums, 1 nullable column. No data rewrites. It's safe
to run before the API deploy, because old code ignores the new tables. Runbook:

1. Count `drizzle.__drizzle_migrations` against the journal (currently 36 = 36).
2. Get a yes, then run `pnpm db:migrate`.
3. Deploy the API.
4. Merge the web.

## Decisions (2026-11-04)

1. **Who posts:** approved builder/developer reps only. Staff review, approve and verify; they
   never enter a project themselves.
2. **RERA:** a project whose construction status is `upcoming` or `under_construction` cannot
   be submitted without a RERA number and state. A `ready` project can. The "RERA verified"
   badge still shows only after staff have checked the number.
3. **Enquiries:** go to the project's builder (the rep who posted it) through the same reveal
   flow as listings. Units in the project listed by others still reach their own posters.
4. **Pricing detail:** "from ₹X" per configuration. Tower and floor price lists are not in v1.
5. **Paid:** free for now. Nothing in this schema changes when pricing is decided.

## Size

About 1.5–2 weeks: the API (schema, repository, routes, review queue) about 5 days, web (list,
detail, builder page, posting form) about 5 days, tests throughout. The posting form is the
largest single piece.
