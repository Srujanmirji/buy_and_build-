# Builders and new projects

Observed on NoBroker with REA's browser, 16 Oct 2026, signed out; nothing was requested,
downloaded or submitted. 99acres and MagicBricks are the bigger builder platforms but block
automated browsers; their builder features are summarised in their own files from public sources.

## The three pages

### 1. New-projects search (`/new-projects-in-whitefield-bangalore`)
- Header: locality chips + "Add more…", **List / Map**.
- Filters in two tabs, **Essentials** and **Preferences**: property type (apartment, villa, plot),
  BHK including half sizes (1.5, 2.5, 3.5 BHK), budget, **status** (under construction / ready to
  move), **possession year** (ready, within 1, 2, 3 or 5 years).
- Count: "Showing 1527 projects in Hagadur".
- **Project card:** photo carousel with ♡ · project name · builder name · address ·
  **price range "₹1.3 Cr – ₹1.7 Cr"** · **₹13,325 /sq.ft** · **"2, 3, 3.5, 4 BHK"** ·
  **area range "788–1,655 sq.ft"** · **"Possession: Dec 2028"** · **View Details** · **Contact Builder**.
- Side links: new projects in nearby localities; a promo for their price-estimate tool (NBEstimate).
- Related SEO pages: `new-launch-projects-in-…`, `under-construction-projects-in-…`.

Evidence: ev_99594bb49297b2f264bb561a05c2a9b5aa945f1b86acc7a3685a30238f7f5c68

### 2. Builder page (`/prestige-group-projects-bangalore`)
A projects search pre-filtered to one builder, with a **builder filter** listing "Grade A
Builders" (Prestige, Brigade, Sobha, Godrej…) and a "Search builder name" box. Carousels of
"launch" and "luxury" projects. URL pattern `/{builder}-projects-{city}`.

Evidence: ev_7c734f5d7e2ab25632c8a684c0ed7643449484f5e365955b65801dcbd993af8a

### 3. Project page (`/brigade-belvedere-budigere-cross_bangalore-prjt-…`)
Top to bottom:
1. Breadcrumb: Home / New Project in Bangalore / New Project in Budigere Cross / project.
2. Gallery (one large + four small, "View All 7 Photos", one tile is the location map) with a
   **"RERA CERTIFIED"** badge, ♡ and share.
3. Header card: **RESIDENTIAL** tag · name · address (links to map) · **builder logo, "By Brigade
   Group", "Est. 1986 | 275 Projects"** · **₹1.38 Cr – ₹2.44 Cr** · **● Under construction ·
   possession March 2031** · **Show Interest**.
4. Fact tiles: **unit configuration** (1, 2, 3, 3.5 BHK) · water supply · **units 1,750** ·
   **towers 5** · **project area 10.75 acres**.
5. Action row: **"Get benefits worth ₹2 lakh — Claim Now"** · **Download Brochure** · **Contact Builder**.
6. Key features (three short highlights).
7. **Floor plans**, tabbed by BHK. Each plan: **carpet, built-up and super built-up area** and an
   **efficiency ratio** (carpet ÷ super built-up, e.g. 63%), with **Request Price** and **Request Floor Plan**.
8. Amenities grid with "View all".
9. Long-form overview: land, towers, units, storeys (G + 43), landmark, possession date,
   **RERA number in full**, survey address, map link.
10. **Configuration and price table** (BHK · carpet-area range · price "On request").
11. "Why invest?", amenities grouped (outdoor, recreation, kids).

Evidence: ev_d349985bd4dbd064aecd8d64564a381ba47d77ac15cef9c92cecb79b0d0b7306

## How builder pages make money: every button is a lead
Show Interest · Contact Builder · Request Price · Request Floor Plan · Download Brochure ·
Claim Now. Six doors, each asking for a phone number, each a lead the builder pays for. Prices
are often hidden ("On request") on purpose — the price is the bait.

---

## What a project needs in our database
Today every listing is one property. A project is a parent with many unit types:

```
builders        id, name, logo, established_year, rera_promoter_id?, verified_at, city ids
projects        id, builder_id, slug, name, property_type, status (pre_launch | under_construction | ready),
                possession_date, rera_number, rera_state, land_area_acres, towers, total_units,
                storeys, address, locality, city, pincode, lat, lng, water_supply, amenities[],
                description, published_at, moderation status
project_units   id, project_id, bhk (numeric: 1.5, 2.5 allowed), carpet_sqft, built_up_sqft,
                super_built_up_sqft, price_min_paise, price_max_paise, price_on_request
project_media   id, project_id, kind (photo | floor_plan | brochure | video | location_map),
                unit_id?, url, sort
project_leads   id, project_id, unit_id?, user_id, kind (interest | price | floor_plan | brochure |
                visit), created_at — the thing builders pay for
```
The card's price range, ₹/sq ft, BHK list and area range are **computed** from `project_units`,
never typed twice. Efficiency ratio is `carpet ÷ super built-up`, also computed.

## What to take
1. Project pages built exactly in that order: gallery + RERA badge → header card with builder
   and possession → fact tiles → floor plans by BHK with three areas → amenities → details table.
2. **RERA number required before a project goes live**, shown in full, with a link to the state
   RERA site so buyers can check it themselves. (Karnataka: `rera.karnataka.gov.in`.)
3. **Show the price when the builder gives one.** "On request" everywhere is a known complaint;
   allow it per unit, but rank projects with prices higher.
4. Leads into one place: every "request" button writes a `project_leads` row, notifies the
   builder through the notifications system, and counts toward what the builder pays for.
5. Builder pages at `/builders/{builder}` and projects at `/projects/{city}/{project}`, server-
   rendered (see `architecture.md`).
6. Not copying: the "benefits worth ₹2 lakh — claim now" pressure banner, and hiding photos.
