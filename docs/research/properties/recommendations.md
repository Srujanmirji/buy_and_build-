# What to build into Properties — in order

Based on `nobroker.md` (observed), `magicbricks.md` and `99acres.md` (secondhand),
`comparison.md`, and the deeper dives: `onboarding.md` (how people get an account),
`builders.md` (projects and builder pages), `architecture.md` (how the tech works) and
`speed.md` (mobile speed test: 99acres fastest, NoBroker heaviest). `features.md` is the one-page
list of which feature comes from which site, and records the design direction. The principle: **copy the patterns, not the pages.** Their layouts, text and
brand are theirs. The ideas below are common across the industry and free to build our way.

## Where we stand
The database is closer to the leaders than the screen is. A listing already stores deposit,
maintenance, available-from, furnishing, carpet and plot area, floors, facing, parking,
amenities, latitude and longitude, photos, floor plans, video, ownership proof, moderation
states, and view, enquiry and reveal counts. Most of that never reaches the page, and some of
the page is fake or dead:

- **Photos can't be uploaded.** The `listing_media` table exists; nothing writes to it.
- The 7 quick-filter pills and the **Map** button highlight but don't change the results.
- The price-trend box shows Hyderabad localities with invented numbers.
- All 6 published listings are test data.
- **Google can't read our property pages.** The website is a client-rendered app: fetched raw,
  `/properties` contains no listing text. NoBroker's pages arrive fully rendered and cached for
  2 hours. Fixing this comes before any SEO work — see `architecture.md`.

## Our edge
1. **Coverage beyond the metros.** We're planned for all of India. NoBroker is metro-deep and
   shows zero listings in Hubli, so tier-2 and tier-3 cities are where an all-India newcomer can lead.
2. **One platform.** After someone finds a house, we also sell the cement and the plumber.
   NoBroker earns from loans, movers and painting after a contact; we can earn from
   materials and trades — things nobody else on this list sells.
3. **Trust.** MagicBricks' biggest complaint is fake listings. We already hold ownership proof
   and a review queue. Make that visible.

---

## Phase 1 — make it real (before launch)
| # | Build | Why (seen where) |
|---|---|---|
| 1 | **Photo upload** for listings: up to ~20 photos, pick a cover, reorder. Reuse the storage module (add a `listings` folder) | Every portal; a listing without photos doesn't get contacted |
| 2 | **Show what we already store** on the listing page: deposit, maintenance (included or extra), available from, furnishing, carpet area, floor "3 of 4", facing, parking, amenities, age | NoBroker's 8-tile fact grid and overview table |
| 3 | **Price per sq ft and an EMI estimate** on the card and the page (calculated, nothing stored) | NoBroker on every sale card |
| 4 | **Make the filters work:** BHK chips, furnishing, ready vs under construction (new field), available-from, and wire or remove the quick pills | All three |
| 5 | **Remove or fix the fakes:** the Hyderabad price box, dead Map button, sponsored property ads, and delete the 6 test listings (with your go-ahead) | Our scan |
| 6 | **Purpose-specific cards:** sale cards show price, ₹/sq ft and EMI; rent cards show rent, deposit and available-from | NoBroker |
| 6a | **Server-render the public property pages** (search, listing, later locality/builder/project) — React Router 7 framework mode is the natural route | `architecture.md`; NoBroker serves finished HTML |
| 6b | **Sign in where the visitor is:** a phone-number pop-up over the listing, worded for the action ("Sign in to see the owner's number") | `onboarding.md`; NoBroker |

## Phase 2 — trust and the contact loop
| # | Build | Why |
|---|---|---|
| 7 | **One-tap "report this listing":** listed by broker · sold/rented · wrong info. Three reports pause it for review | NoBroker; answers MagicBricks' fake-listing problem |
| 8 | **Verified badge earned on evidence:** ownership proof checked in moderation sets `is_verified`. Say what was checked | 99acres' free verification ("+80% responses", their claim) |
| 9 | **Owner sees who revealed:** a list of buyers who unlocked the number, with date | 99acres "Viewed Contact"; we already count reveals |
| 10 | **Both sides get details on a reveal:** the owner gets the seeker's name and number too, so the owner can call back | NoBroker "both parties receive contact information" |
| 11 | **Mark as sold or rented** from the owner's dashboard; it leaves search, and the page says so | All |
| 12 | **Schedule a visit:** the seeker picks a slot, the owner confirms. Later: open-house slots ("showing Saturday 10 AM") | NoBroker |

## Phase 3 — rent properly
| # | Build | Why |
|---|---|---|
| 13 | Rent fields: **preferred tenants** (family, bachelors, company), pets, non-veg, water supply | NoBroker filters and tiles |
| 14 | Rent filters: availability (immediate / 15 / 30 days), preferred tenants, furnishing | NoBroker |
| 15 | **"Where this rent sits"** strip, once there are ~15+ rentals in a locality. Real numbers only | NoBroker's heat-strip |

## Phase 4 — sell side and growth
| # | Build | Why |
|---|---|---|
| 16 | **Short posting start:** purpose → type → locality → price → photos, saved as a draft at every step. Ask for details after the basics | NoBroker posts from one screen; we make people finish onboarding first |
| 17 | **Saved searches and alerts** through the notifications we're already building | NoBroker "Save Search" |
| 18 | **City and locality pages for every city we have listings in**, generated from our data: live listing counts, real average ₹/sq ft, nearby schools and hospitals, an FAQ. Pages appear only once a locality has enough real listings — no empty pages | NoBroker, 99acres. For an all-India site this is the main way Google finds us |
| 19 | **Paid boost** for owners: a "featured" slot, clearly labelled. Only once there is enough traffic to sell | All three; don't sell reach we don't have |
| 20 | **After-contact services from our own catalogue:** "Building or renovating? Materials and contractors for this area" on the listing | Our edge: NoBroker does this with movers and painting |

## Phase 5 — builders and new projects
See `builders.md` for the page layout and the five tables (builders, projects, units, media,
leads). Start assisted — our team creates the first builders' project pages — and add a builder
self-serve dashboard when builders ask for one. RERA number required before a project goes live.

## Deliberately not copying
- **Paid filters** (NoBroker "Premium Filters"). It frustrates users; our paywall is the contact.
- **Hiding photos from free users.** Same reason.
- **Burying free listings** to force upgrades — MagicBricks' worst reviews.
- **Money-back "guaranteed tenant" plans.** They need a field team.
- **A 1,900-link footer.** Build locality pages that are genuinely useful; link them sensibly.
- **Chat pop-ups that cover content on mobile.**

## Open questions for Yuvaraj
1. Agents: welcome as paying customers (MagicBricks and 99acres), or owner-first (NoBroker)?
   It changes the brand promise.
2. Who does on-site verification visits across India — our own team, partners per city, or
   video verification? That's what makes a badge mean something.
3. PG and flatmates: in scope? Big in student towns like Dharwad.
4. Real localities and rough ₹/sq ft for the first locality pages.

## How to fill the MagicBricks and 99acres gaps
Both block automated browsers, and we respect that. If you want their journeys documented
first-hand, open these pages in your own browser and send screenshots: home, a buy search, a
rent search, one listing of each, and the post-property start. I'll add them to their files.
