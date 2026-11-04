# PG and co-living: data model (draft for sign-off)

Status: **signed off and built 2026-11-04** (migration 0045). Built with one change, below. The migration runs against the
production database (`apps/api/.env`), so it needs an explicit yes first.

## Why

A PG (paying guest) or co-living place rents **beds**, not a whole home. Today's form forces
it into "flat for rent": one rent, bedrooms, furnishing. Students and young workers searching
for a PG want something else: the price **per bed** for each type of sharing, whether food is
included, who it is for (boys, girls, or both), and the house rules (gate closing time, guests).

## The shape, in one line

A PG is **one listing** with `property_type = 'pg'` (rent only), plus a small table of
**room options**: "single room ₹9,000 a bed", "twin sharing ₹6,500 a bed", and so on.

## What already exists (reused, not duplicated)

- The listing itself: title, locality, map pin, photos, video, voice-over, amenities,
  description, moderation, reveals and contact gating, saved searches, shortlist.
- `monthly_rent_paise` holds the **lowest** bed rent, so price filters and sorting keep
  working with no new search code ("from ₹6,500 a bed").
- `security_deposit_paise`, `notice_months`, `lock_in_months`, `non_veg_allowed`,
  `amenities` (gaining wifi, laundry, housekeeping, meals).

## New on `estate.listings` (all null unless `property_type = 'pg'`)

| column            | type          | notes                                                     |
| ----------------- | ------------- | --------------------------------------------------------- |
| pg_for            | text null     | `men`, `women` or `anyone`. **Required for a PG.**        |
| pg_suitable_for   | text[]        | `students`, `working`; empty means either                 |
| meals             | text[]        | `breakfast`, `lunch`, `dinner`; empty means no food       |
| gate_closes_at    | time null     | null means no curfew                                      |
| guests_allowed    | boolean null  | overnight guests                                          |
| pg_operator_name  | text null     | the PG's own name ("Sri Sai Ladies PG"), shown as written |

Checks: these are only set on a PG, and a PG must have `pg_for`.

## Room options: `estate.listings.pg_room_options` (jsonb)

Built as a jsonb column on the listing instead of a separate table: the same fields, validated
by the service (one to six, each kind of room once), with a database check that a PG has rooms
and nothing else does. Sharing search uses `@>` on it. A table is the upgrade if room options
ever need their own queries.

### Planned as a table `estate.pg_room_options`

| column            | type                  | notes                                        |
| ----------------- | --------------------- | -------------------------------------------- |
| id                | uuid pk               |                                              |
| listing_id        | uuid → listings       | cascade delete                               |
| sharing           | smallint              | 1 = single room, 2 = twin, … 4               |
| rent_paise        | integer               | per bed, per month; > 0                      |
| has_attached_bath | boolean default false |                                              |
| has_ac            | boolean default false |                                              |
| beds_available    | smallint null         | the owner's own count; null = not saying     |

Unique on (listing, sharing, attached bath, AC). One to six options per PG. Saving them sets
`monthly_rent_paise` to the lowest rent in the same transaction, so it can never drift.

## Web

- **Post form:** "PG / Co-living" as a fourth choice next to Residential, Commercial and Plot,
  rent only. Step 3 (Property profile) asks room options instead of bedrooms and one rent,
  plus who it is for, meals and suitable for. Step 5 (Amenities and rules) adds gate time
  and guests.
- **Search:** a **PG** tab next to Rent, with filters for Men / Women, food included and
  sharing. The filters live in the URL, like the rest.
- **Card:** "Twin sharing · from ₹6,500 a bed · Women · Food included".
- **Listing page:** a room options table (sharing, bath, AC, rent per bed, beds free), then
  food and rules.

## Decisions (2026-11-04)

1. **One listing per PG**, with room options for each type of sharing.
2. **Owners and agents post PGs for free**, the same as other listings.
3. **PGs get their own tab in search**, next to Buy, Rent, Commercial and Plots.
4. **"Men / Women / Anyone" is required** on every PG.
5. Co-living brands list each building as its own listing for now (default; not asked).

## Not in this plan

Booking a bed or paying online, availability calendars, and the mobile app. Each can follow
once the listing side is live.
