# Recon: Square Yards → Buy N Build Properties

Date: 2026-10-31. Reference for **information architecture and function only**. No Square Yards
logo, imagery, copy, code or data is used. The visual target is the user's own generated image,
`replica/reference-ui.webp`.

## Method and limits

- Public pages only, read at human speed in the built-in browser. No sign-in, no crawling, no
  bundles, no network capture. Three pages read: home, a city results page, one project page.
- Every fact below is marked **[O]** observed on a page, or **[A]** assumed or inferred.
- The tools menu items (calculators, legal services) were seen only as link labels. Their pages
  were not opened.

## Sources

| source | URL | used for |
| --- | --- | --- |
| Home | https://www.squareyards.com/ | nav, hero search tabs, home sections, footer groups |
| City results | https://www.squareyards.com/sale/property-for-sale-in-hyderabad | filters, sort, card anatomy |
| Project page | https://www.squareyards.com/godrej-brooklyn-avenue-kukatpally-hyderabad-npd-344376 | detail page sections and actions |
| Prior research | `docs/research/properties/*.md` (99acres, NoBroker, MagicBricks, gaps) | cross-checks |

## Tooling actually available (verified, not assumed)

- Replica skills that exist in this environment: `replica-recon` (used for this file),
  `replica-architect`, `replica-design`, `replica-build`, `replica-diff`, `replica-test`,
  `replica-backend`, `replica-brand`, `replica-deploy`, `replica-launch`, `replica-entrepreneur`.
- REA MCP tools exist (e.g. `capture_web_screenshot`, `compare_web_screenshots`,
  `inspect_web_page`), but REA is for reverse engineering. Pointing it at Square Yards would
  break the "no source, no private APIs" rule, so it was **not used on Square Yards**.

## Screen inventory

| ID | screen | route (ours) | purpose | key components | states |
| --- | --- | --- | --- | --- | --- |
| S01 | Properties landing | `/properties` | search entry, discovery | navbar + mega menus, hero, search tabs, chips, card row, city strip, locality, budget, possession, insights, sell CTA, footer | [O] filled; [A] empty city |
| S02 | Search results | `/properties/search` (new) | browse and filter | sticky search bar, breadcrumbs, filter sidebar, sort, cards, pagination | [O] filled; [A] loading, empty, error |
| S03 | Listing detail | `/properties/:code` | judge and contact | gallery, price, specs, amenities, map link, seller panel, share, shortlist, compare, similar | [O] filled |
| S04 | City / locality | `/properties/in/...` | SEO browse by place | listing grid, locality links | exists |
| S05 | Post property | `/properties/post` | supply | guided steps | exists |
| S06 | Compare | `/properties/compare` (new) | side-by-side | spec table | [A] empty, 1–3 items |
| S07 | Tools | `/properties/tools` (new) | EMI, affordability, price per sq ft | calculators | [A] |
| S08 | Projects | `/properties/projects` (new) | new projects and builders | honest unavailable state | — |

## Observed Square Yards IA

- **Top nav [O]:** city picker, Buy, Rent, Manage, Finance, Interiors, … plus "Post property"
  and "Login". The menus mix property search with services.
- **Hero search tabs [O]:** Buy · Rent · Projects · Valuation · List Property · Agents. City
  select, locality text, a Search button.
- **Home sections [O]:** hot-selling projects, refer-a-friend, price insights, more property
  links (budget bands: under ₹50 L … above ₹5 Cr; types: apartment, plot, builder floor, villa,
  house, office, shop, warehouse), top localities, top developers, research and media.
- **Results page [O]:** H1 "Property for Sale in {city}", count, segment tabs (All / New
  Project / Resale / Auction / Owners / Zero Brokerage). Sidebar filters in this order: Budget
  (min/max), Size, Building type (residential/commercial), Property type, Bedrooms, Zones,
  Localities, Furnishing, Posted by, Possession, Amenities. Sort: Relevance, Price ↑, Price ↓,
  Area ↑, Area ↓, Newest. More results load on scroll [A].
- **Result card [O]:** photo count badge, "Recently added" tag, title, "2 BHK Flat for Sale in
  {locality}", price, config, saleable area, extra spaces, possession, parking, furnishing,
  poster name, "View Number" and "Contact Agent".
- **Project page [O]:** sticky section tabs (About, Floor plans and pricing, Market trends,
  Gallery, RERA, Compare, Reviews, Developer, Recommended, Resale). Actions: shortlist, share,
  see on map, WhatsApp, get a call back, enquire. Floor plans by BHK, amenities in groups,
  nearby landmarks, locality profile.
- **Footer [O]:** company, legal, network sites, for professionals, tools, community, app,
  contact.

## What we take, and what we don't

- **Take [pattern]:** results-page filter order, sort vocabulary, budget bands, card anatomy
  (price, config, area, possession, furnishing, posted-by), compact sticky search bar,
  breadcrumbs, section tabs on detail, compare and tools as first-class entries.
- **Do not take:** "View Number" that reveals a phone without a gate. Our phone stays behind
  `POST /leads/reveal` (see AGENTS.md). Also not taken: Valuation, Auction, Zero Brokerage,
  Interiors and Finance upsells, ratings and reviews, transaction history and price trends.
  We have no such data and will not invent it.

## Inferred data model gaps (ours)

| entity | have it? | evidence | confidence |
| --- | --- | --- | --- |
| Listing (sale/rent, BHK, area, furnishing, possession, photos) | yes | `PublicListing` contract | high |
| Pagination offset on search | **no**, limit only | `openapi.yaml` `/v1/listings/search` | high, added in this branch |
| Area sort | no | sort enum is recent/price only | high, deferred |
| Project / Builder | **no** | no table, no endpoint | high, NEW BACKEND |
| Saved search (server) | no | no table | high, done locally in browser for now |
| Coordinates for map | no, locality text only | `PublicListing.localityPublic` | high |
| Price trends / transactions | no | — | EXTERNAL DATA |

## Size

M. 8 screens, 7 flows, one small API change (offset). The hard parts: (1) the results page
with server-side filters in the URL and all four states, (2) projects/builders, which need a
backend that does not exist, and (3) a map without coordinates and without a new map dependency.
