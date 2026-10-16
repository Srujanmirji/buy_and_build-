# How a property portal works — and how ours should

## What we can actually see of NoBroker's tech
Observed 16 Oct 2026 from what any visitor's browser receives: response headers, the HTML of
one public search page, and the list of hosts the page loads from (REA network capture
ev_9a2cabe2e954219b33317ce5200d7d15f9d4ca575968faf5e8a0bac203d562a5). Their private APIs were
not called or mapped, and their code was not taken apart.

| Layer | What we saw | What it means |
|---|---|---|
| Edge | `via: 1.1 google` (twice) | Google Cloud load balancer / CDN in front |
| Web server | `server: nginx`, `x-powered-by: Express` | Node.js (Express) behind nginx |
| Rendering | The raw HTML of a search page already contains the listings, "Get Owner Details" ×25, and the page title ×48 — 1 MB of finished page | **Server-side rendering of React.** Google reads full pages without running JavaScript |
| Caching | `cache-control: public, max-age=7200`, `x-cache-status: miss` | Search pages cached for **2 hours** at the edge; the first visitor pays, the rest are instant |
| Static files | 56 scripts, 12 stylesheets, icons from `assets.nobroker.in` | Separate static-asset domain on a CDN |
| Photos | `images.nobroker.in/images/{listingId}/{listingId}_{n}…`, 25 `loading="lazy"` images | Separate image domain; photos stored per listing; only visible photos load |
| Maps | `maps.googleapis.com` | Google Maps for map view and directions |
| SEO | canonical link per page, `robots: index, follow`, schema.org **FAQPage** (12 Q&A) + **WebSite/SearchAction**, a sitemap, Android app deep-link (`android-app://com.nobroker.app`) | Each locality page is built to rank, and to open in the app on phones |
| Measurement | Google Analytics + Tag Manager, Google Ads and DoubleClick, Microsoft Clarity (session recordings), Bing, Criteo (retargeting) | Heavy ad retargeting: visitors who leave are followed with ads |
| Robots policy | `robots.txt` blocks `/api/v1…v5/`, `/admin`, `/profile/`, `/on-boarding/`, `/chat` | Several API generations live side by side; private areas kept out of Google |

MagicBricks and 99acres sit behind Akamai and refused automated browsers, so their stacks were
not observed. No public engineering write-ups were found for any of the three; job-board data
lists Elasticsearch, Kafka, Redis and Spring among Info Edge (99acres' parent) skills, which
fits the usual pattern but says nothing about 99acres specifically.

## How a portal like this works (the general shape)
```
 visitor ──► CDN (cache pages 1–2 h, images, scripts)
               │
               ▼
        web server (server-rendered pages: search, listing, locality, project)
               │            ▲
               ▼            │ cached results
            API ──────► search index (filters, geo, sort)   ◄── indexer
               │                                              ▲
               ▼                                              │ change events
          main database (listings, users, leads, payments) ───┘
               │
               ├──► job queue ──► image resizing · SMS/WhatsApp · emails · alerts · reindex
               └──► object storage (photos, floor plans, brochures, KYC) ──► image CDN
```
Four ideas carry most of the weight:
1. **Pages Google can read** — server-rendered or pre-rendered, cached at the edge.
2. **A search index separate from the database** once listings reach the hundreds of thousands.
3. **Photos in object storage, resized once, served from a CDN** in several sizes.
4. **Everything slow happens in a queue** — resizing, messages, alerts — never while a user waits.

## Us, today
| Layer | Buy & Build | Gap |
|---|---|---|
| Web | React 19 SPA (Vite) on Vercel | **`/properties` arrives as an empty shell**: fetched raw, the page contains no listing text at all (checked 16 Oct). Google sees nothing. This blocks the all-India SEO plan |
| API | Express 5 on Railway (not yet deployed) | fine |
| Database | PostgreSQL 16 + PostGIS, Drizzle | fine for a long time; listings already store latitude/longitude |
| Search | SQL queries on the listings table | fine until roughly 100k+ live listings |
| Files | `storage` module writes to a Railway volume; folders `kyc`, `deliveries`, `products` only | no `listings` folder, no resizing, no CDN — fine for KYC, not for millions of photos |
| Queue | Redis + BullMQ planned, not built | needed for photo resizing and alerts |
| Notifications | inbox built (outbox pattern), push planned | fine |

## What I'd build, in order (no new services until each is needed)

### 1. Server-rendered public pages — now, before any SEO work
The listing, search, locality, builder and project pages must arrive as finished HTML.
Options, cheapest first:
- **a. React Router 7 framework mode on Vercel** — we already use React Router 7; its framework
  mode renders on the server per route. Public pages server-rendered, the account/admin/seller
  areas stay as they are. Most natural fit.
- **b. Pre-render on the API**: Express renders the public pages from the same React components.
  More moving parts.
- **c. Next.js** — a migration; not worth it for us.

Then cache those pages at Vercel's edge for minutes to hours (NoBroker uses 2 hours), and
purge a listing's page when it changes. Add canonical links, a sitemap generated from the
database, and schema.org `RealEstateListing` / `FAQPage` / `BreadcrumbList`.

### 2. Photos — with the photo-upload feature
- Keep the storage module's safety rules (type allowlist, size cap, no SVG), add a `listings` folder.
- On upload: store the original, queue a job to make 3 sizes (thumbnail ~400px, card ~800px,
  full ~1600px, WebP), strip location metadata from the image.
- Serve from a CDN with long cache headers. At all-India scale this means **object storage**
  (S3-compatible, e.g. Cloudflare R2) instead of a single volume — a new service, so it needs
  your go-ahead when we get there. A volume is fine for the first thousands of photos.

### 3. The queue — with photos or alerts, whichever comes first
Redis + BullMQ, as already planned in the project rules: image resizing, saved-search alerts,
push and WhatsApp, listing expiry, reindexing.

### 4. Search — stay on Postgres until it hurts
- Indexes on the filters people actually use (city, purpose, type, bedrooms, price, status),
  a GiST index for "near me" and map bounds (the project rules already call this out).
- Full-text search on title, locality and project name with Postgres `tsvector`.
- Move to OpenSearch/Elasticsearch only when queries slow down at real volume — likely
  100k+ live listings. Feed it from database change events through the queue.

### 5. Builders and projects
New tables (see `builders.md`): `builders`, `projects`, `project_units`, `project_media`,
`project_leads`. Leads write a row and a notification in the same transaction — the pattern
the notifications work already uses.

### 6. Measurement — with consent
Analytics only after the cookie choice (we already ask). Retargeting pixels like NoBroker's
(DoubleClick, Criteo, Clarity recordings) only if the client wants paid ads, and only behind
"Accept marketing" — recordings must never capture phone numbers or OTP fields.

## Scale guide
| Live listings | What's enough |
|---|---|
| up to ~10k | one Postgres, volume storage, SQL search, edge-cached pages |
| ~10k–100k | object storage + image CDN, queue, read replica, careful indexes |
| 100k+ | dedicated search index, separate image service, more API instances |

Server-rendered pages are needed at every size: they decide whether anyone finds the site.
