# Properties marketplace redesign: final report

Branch `feature/properties-marketplace-redesign`, cut from `feat/property-shortlist-and-listing-details`
(PR Srujanmirji/buy_and_build#46). Not pushed. No PR opened.

| commit | what |
| --- | --- |
| 6d3011c | Square Yards recon, feature matrix, flows, component inventory, reference image |
| d26c047 | API: `offset` on `GET /v1/listings/search` (OpenAPI, regenerated contracts, route test) |
| a45a9e2 | Results page, compare, tools, projects, nav and search tabs, tokens |
| b51b853 | Test fixes, steadier browser-list hook, rounded affordability |

The numbered acceptance criteria 1–14 were not passed to this session, so this report goes
stage by stage. Map it onto your list. Anything not done is called out below.

## What was built

- **Recon (stage 1):** `replica/recon.md`, `features.csv`, `flows.md`, `component-inventory.md`.
  Three public pages read, nothing scraped. Every fact is marked observed or assumed, and every
  feature is classed MUST / SHOULD / OPTIONAL / NEW BACKEND / EXTERNAL DATA / OUT OF SCOPE.
- **Audit (2):** the existing `/properties` already had sections A–J from the reference: hero,
  floating search, pills, recommended + guest panel, cities, app promo, localities, explore-by,
  insights (honest empty), sell CTA and footer. It also had a compact header on scroll. So the
  work went into the gaps, not into rebuilding those sections.
- **Architecture (3):** one new API param (`offset`, capped at 10,000). No schema change and no
  migration, so nothing touched the production database. `propertyUrl()` now points at
  `/properties/search`, which moved every menu, tile and budget link in one place.
  `useListingSearch` is shared by the landing and results pages. `shouldRevalidate` stops the
  server loader re-running on a filter change that the browser already handles.
- **Tokens (4):** alt ground `#F8FAF7`, sage `#3D9B7A` (icons and fills only: 3.4:1 on white
  fails as text), pale sage `#E5EEE8`, 1360px container. Ink, muted, orange and border were
  already the spec values. The CTA orange stays `#BD4000` for white text (5.39:1). `#FF5A00`
  with white text is 3.0:1 and fails WCAG.
- **Core (5):**
  - Nav labels now match the reference (Buy … Insights), each with a mega menu.
  - The compact header is the sticky search bar and always lands on results.
  - Search tabs are Buy / Rent / New Launch / Commercial / Plots / Land / Projects.
  - Landing shows 4 recommended listings with a "View all N properties" link.
  - Results page (`/properties/search`): breadcrumbs, sidebar filters (budget, type, BHK,
    furnishing, possession or availability, tenant and house rules on rent, parking, owner,
    verified) and a phone `<dialog>` drawer. Also grid/list, sort, link pagination, save search,
    and all four list states. Every filter is in the URL and runs on the server.
  - Detail page: breadcrumbs, full-screen photo viewer (arrow keys, Esc), Compare, and "See
    locality on map". Specs, gated contact panel, share and similar listings were already there.
- **Supporting (6):** compare up to 3 (`/properties/compare`), recently viewed and saved
  searches ("Pick up where you left off" on the landing). These live in browser storage only,
  and the page says so. Projects and builders get an honest page at `/properties/projects`.
- **Tools (7):** `/properties/tools` has EMI, affordability (50% of take-home, RBI LTV bands,
  rounded to ₹1,000) and price per sq ft. Map and nearby places shows an honest "not yet"
  because listings carry no coordinates.

## Rules held

- **Contact gating:** no API response or prop gained a phone field. Compare, recently viewed and
  results all use `PublicListing`, which has no contact data. Reveal is still only
  `POST /leads/reveal`.
- **No fabricated data:** no invented listings, counts, trends, RERA or partner claims. The
  reference's "Lodha Upper Thane" card, "2,800+ properties" counts, dated articles, RERA badges
  and store badges were **not** reproduced. The recommended subtitle says "newest", not
  "handpicked".
- **Square Yards:** no logo, assets, copy or code taken. REA tools exist but were **not**
  pointed at Square Yards.
- No new dependency. Money is in paise. No `any`. Main homepage untouched.

## Verification

- `pnpm lint` passes. Web `tsc --noEmit` is clean. Web vitest: 85 files, 768 tests pass.
- API search route test: 6/6 pass, including the new offset test. API `tsc` is clean.
- **Viewports:** all six pages (landing, results, detail, tools, compare, projects) at
  375/430/768/1024/1920, plus 1440, have no page-level horizontal overflow. The only wide
  elements sit inside horizontal scrollers (search tabs, city row, compare table). The tools
  page overflowed by 38px at 768; fixed. The 1200–1439 header falls back to the drawer by design.
- **Polish pass (`/impeccable polish`):** the detector is clean on every new component.
  Its three warnings point at older parts of `properties.css` that this PR didn't touch, so
  they were left alone.
- **Keyboard:** 40 Tab stops on the results page, every one with a visible 2px outline, in
  logical order. The drawer returns focus to "Filters" on Esc. The viewer closes on Esc.
- **Visual diff vs `reference-ui.webp`:** checked side by side, not pixel-diffed. The reference
  is filled with invented content, so a pixel score means nothing. Section order, hero, floating
  search, pill row, 4-up cards + guest panel, city strip and app promo all line up. Where we
  differ, it's on purpose:
  - no featured-project card
  - no locality counts unless real
  - no store badges
  - articles empty
  - header tagline hidden beside the 9-item nav

Screenshots are in `replica/qa/` (01–10), left uncommitted because they show live listing
photos.

## Not done / follow-ups

1. **Projects and builders:** needs a schema, endpoints and a migration on the production DB.
   Ask before running `db:migrate`.
2. **Server-side saved searches and alerts:** needs a table. Browser storage only for now.
3. **Area sort and an amenities filter:** need API changes. The sort enum is recent/price only.
4. **Map / nearby:** needs coordinates on listings, or a geodata provider.
5. **Deploy:** the API offset change needs `railway up --service api --ci` before web relies on
   page 2+. Until then, page links past 1 would show page 1 again.
6. `.claude/launch.json` gained a `web-3001` entry, because another session's :3000 server had
   cached a failed route.
