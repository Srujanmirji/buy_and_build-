# NoBroker — how the property side works

Observed 16 Oct 2026 with REA's browser (Chromium 155, signed out, 1280×720 and 390×844).
Nothing was posted, contacted, subscribed to or scraped. Their code was not taken apart;
everything here is what any visitor sees. Evidence IDs are REA captures and are listed at the end.

**The one-line model:** owners list free; seekers pay for *contacts*. Everything else —
loans, rental agreements, packers, painting — hangs off the moment a seeker unlocks a phone number.

That is our model too (5 free reveals a month, then Premium), which makes NoBroker the closest
reference of the three.

---

## Buy

### Search entry (homepage)
- Three tabs: **Buy · Rent · Commercial**. Rent is selected by default — rent is their volume business.
- City dropdown + one box: *"Search upto 3 localities, societies or landmarks"*. Multi-locality
  search is a core idea: people pick 2–3 areas they would accept, not one.
- Under the box, for Rent: **Full House · PG/Hostel · Flatmates** radios and a **BHK type** dropdown.
- Directly below search: *"Are you a Property Owner?"* → **Post Free Property Ad**. Seekers and
  owners share one homepage; the owner path is one click from the top.
- Then a strip of add-on services (Packers & Movers, Rental Agreement, Painting & Cleaning,
  Home loan eligibility). These are where the money is.
- Footer: ~1,900 internal links — every city × locality × BHK × budget combination
  (`/flats-for-sale-in-koramangala_bangalore`, `/3-bhk-house-for-rent-in-mumbai-mumbai`,
  "Flats for sale in Bangalore below 50 lakhs"). This is their SEO engine.

### Results page (`/flats-for-sale-in-koramangala_bangalore`)
- **Header:** the searched locality as a removable chip + "Add more…" (add localities without
  starting over), **Search**, **Save Search** (→ alerts), **List / Map** toggle.
- **Left filters (sale):** BHK chips (1 RK … 4+ BHK), *New Builder Projects* toggle, price slider
  ₹0–10 Cr, Property status (Under construction / Ready), Furnishing (Full/Semi/None),
  Property type (Apartment, Independent house/villa, Gated community villa, Standalone building),
  Parking (2-wheeler / 4-wheeler).
- A second tab, **Premium Filters (New)** — filters you have to pay for. Filtering is a paid feature.
- **Heading:** a count plus an SEO title — "104 – Flats for Sale in Koramangala…". Under it an
  inventory breakdown: "3 BHK: 49+ · 2 BHK: 43+ · 4+ BHK: 31+…".
  (Their template leaks: the live H1 reads `{subSubLocality}` — a placeholder never filled.)
- **Sort:** "NoBroker Rank" by default. Paying owners rank higher (stated on the owner plans page).
- **Each card (sale):** title "2 BHK Apartment In Kristal Sunstone For Sale In Koramangala",
  society link, full address, *Explore Nearby*, **report abuse** flag, then a fact row:
  - "Not under loan" (encumbrance signal)
  - **₹1.35 Cr · ₹11,905 per sq.ft · ₹77,374/month estimated EMI · 1,134 sqft built-up**
  - photo with "1/29" counter
  - East facing · 2 BHK · 2 bathrooms · car parking
  - **Get Owner Details** (primary, red), shortlist ♡, and sometimes *"Owner is available to chat now · Start Chat"*
  - "Nearby:" landmark chips
- Between cards: a **Top Societies in your search** carousel (society pages are another SEO surface).

### Listing page (sale)
- Sticky summary bar: type badge (Resale), title, address, **₹1.35 Cr Negotiable · ₹77,374/month EMI · 1,134 sq.ft**, **Need Home Loan? → Apply Loan**.
- Gallery: one big photo + two small, "+26" overlay, **Photos** and **Location** tabs, **Shortlist**, a **LIVE** badge.
- 8-tile fact grid with icons: bedrooms, posted on, bathrooms, possession, balcony, society, parking, power backup.
- Primary actions: **Contact** and **Schedule Visit**, with a **"Verified Availability"** badge.
- **"Report what was not correct in this property":** one-tap buttons **Listed by Broker · Sold Out · Wrong Info**. Crowd-sourced moderation on every listing.
- Overview table: age of building, ownership type, maintenance per sq.ft, flooring, built-up *and* carpet area, furnishing, facing, floor "1/4", parking, gated security.
- Neighbourhood: "Get directions from your location", then tabs **Transit · Essentials · Utility** with distance and walking time (bus stops, metro, train, airport).
- Long tail of internal links: nearby localities, sub-localities, "people also searched for", top societies, popular projects, budget URLs.
- Exit poll: *"Did you like the property? 👍 👎"*.

### Buyer plans (`/buyer/plans`)
| Plan | Price (3 months) | What you get |
|---|---|---|
| Property Expert | ₹1,999 + GST | up to 50 contacts, a dedicated expert who shortlists and books visits, free loan assistance, legal and interior consults, "100% cashback*" |
| Expert MoneyBack | ₹4,999 + GST | the same, plus "guaranteed property or 100% refund" |

They sell a **person**, not a feature: "Dedicated Property Expert · negotiates the best price".

---

## Rent

### Results page (`/flats-for-rent-in-koramangala_bangalore`)
- Filters are rent-specific: BHK (incl. 1 RK), rent slider ₹0–5 lakh, **Availability**
  (Immediate / within 15 days / within 30 days / after 30 days), **Preferred tenants**
  (Family · Company · Bachelor male · Bachelor female), Gated societies, property type,
  furnishing, parking, **Show only lease properties**, **Include nearby properties**.
- **Card fact row:** **₹35,000 rent (Non-Negotiable) · ₹1,50,000 deposit · 900 sqft built-up**,
  and a maintenance flag ("No extra maintenance" / "+ ₹0 maintenance"). Then furnishing,
  BHK, **preferred tenants**, **available from**. Then **Get Owner Details**, ♡, report flag.
- The bottom half of the page is **generated locality content**: "Living in Koramangala — local
  insights for tenants from NoBroker database", schools / hospitals / supermarkets lists, and an
  FAQ answered from their own data ("260 owner-listed properties within 5 km of Silk Board",
  "nearest metro station is 2.1 km"). Every locality page gets unique text for Google for free.

### Listing page (rent)
- Summary: **₹35,000 (maintenance "Included") · 900 sq.ft · ₹1,50,000 deposit · Apply Loan**.
- Tiles: bedrooms, property type, **preferred tenant ("Anyone")**, **possession ("Immediately")**,
  parking ("Bike"), age of building, balcony, posted on.
- **"The owner will be showing this property at 10:00 AM tomorrow! → Join Visit"** — open-house
  slots. One owner shows the flat to many tenants at once instead of answering 20 calls.
- Report buttons change with the purpose: **Listed by Broker · Rented Out · Wrong Info**.
- Rent-only facts: water supply ("Corporation"), **pets allowed**, **non-veg allowed**, gated security.
- **A rent heat-strip:** "14k · 21k · 28k · 36k" with a marker showing where this rent sits in the
  neighbourhood ("High Rent" icon). Fair-price context without a separate page.

### Tenant plans (`/tenant/plans`, 90 days)
| Plan | Price | Notes |
|---|---|---|
| Freedom | ₹1,649 + GST | on-call assistance |
| Relax | ₹3,999 + GST | on-call assistance |
| MoneyBack | ₹5,999 + GST | money back if no house |

All of them include: premium filters, early access to 5,000+ properties, **unlock full property
photos** (free users see fewer photos), **25 owner contacts**, instant alerts, relationship manager.

---

## Sell / post a property (owner side)

### The form (`/list-your-property-for-rent-sale`)
- Headline: **"Sell or Rent your Property For Free"**.
- Step 1 fits on one screen: **Name · Email · Mobile (+91) · City**, a **WhatsApp updates**
  toggle (on by default), then **Property type** tabs (Residential · Commercial · Land/Plot)
  and **Ad type** (Rent · Resale · PG/Hostel · Flatmates). Button: **Start Posting Your Ad For FREE**.
  The account is created *by* posting; there is no separate sign-up step first.
- Fallback for people who don't type: **"Give a missed call to 869-000-5267 to get help with your listing."**
- Promises to the owner: **No calls from brokers** (number kept confidential), **only verified
  tenants can call you**, **save brokerage**.
- "How it works": list in minutes → **goes live after verification** → tenant requests contact,
  *both* sides receive each other's details → meet directly; NoBroker can make the rental
  agreement and deliver it to your door.
- The homepage also mentions listing **via WhatsApp**.

### Owner plans (`/owner/plans`, 45 days)
| Plan | Price | Headline promise |
|---|---|---|
| Relax | ₹3,399 + GST | on-call assistance |
| Super Relax | ₹5,899 + GST | house-visit assistance |
| MoneyBack | ₹6,999 + GST | guaranteed tenant or 100% money back |
| Super MoneyBack | ₹10,999 + GST | personal field assistant |

Included: **top-slot listing for 5× visibility**, the property promoted on their social media,
someone shows the property for you, and a relationship manager who screens tenants on the phone.
Their FAQ says plainly that paying raises your NoBroker Rank.

---

## Design and mobile
- **Colours:** coral red for every buy-side primary action (Search, Get Owner Details, Contact),
  teal for every owner-side action (Post Your Property, Post Free Ad). Users learn "red = find,
  green = list" without reading.
- Flat, dense, information-first. Cards are boxed tables of facts rather than big photos.
  Icons label every fact tile.
- **Mobile (390px):** an "Install app" banner on top; a **sticky bottom bar: Sort · Premium
  Filters · Filters**; a floating **Map view** pill; nearby-locality chips high up the page.
- A chat assistant ("Natasha") pops up on every page.
- **Weak spots:** visible template bug in the H1; the chat pop-up covers content on mobile;
  the footer link wall is long. The page is built for Google first and people second.

## Coverage outside the metros
`/property/sale/hubli/Hubli` loads the full filter UI and **zero listings** — an empty H1 and no cards.
NoBroker's depth is in the big metros; smaller cities like Hubballi–Dharwad are a gap.

## Evidence
| Page | REA evidence |
|---|---|
| Homepage | ev_3a832f7d79998490a1258237eeef6d00046d6a15dc0e0064381f8d04ad61dfb1 |
| Rent and sale results (Koramangala) | ev_08591a9da99bca01a7936903042a959601d89e734710887922a85bb662f8eca9 |
| Rent listing | ev_02f1f5b9d7b0b74b50a5e7ea5147bc15b3a26a7d62ade726336b4d501d9da3eb |
| Sale listing | ev_07990f4f906190483c4fa41aceaf8f0f14c9916e61c214f219b984eb1eb1cc25 |
| Post property | ev_46e5a9bc2941e39eca7c3b1305335e358afea5e338a8c8be876b5f215a0816eb |
| Rent results, mobile | ev_ceef8cea4556b0c2195e34b12d01b9d1e48e29ff831cecaa4b5d726240feaa0c |
| Hubli sale search | ev_3953798593148ff94dd51febc900c3d64b7ad8a12a6402860514e98bae445baf |
| Tenant / owner / buyer plans | ev_92a115ab…, ev_06e6346a…, ev_e490b622… |

Limits: signed out only, so the unlock flow after "Get Owner Details" (sign-in, then contact
shown or paywall) was not observed. Plan prices are list prices on the day; they change often.
