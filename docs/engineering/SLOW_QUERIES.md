# Slowest public queries

Measured on 30 December 2026 on a laptop's Postgres 18, with a throwaway database: every
migration applied, 20,020 listings from `scripts/seed-load-test.mjs` (4 photos each), 5,000
businesses, 3,000 products with about 21,000 offers, 300 sellers and about 19,000 made-up
pincodes. Each statement is the one the repository sends, run with
`EXPLAIN (ANALYZE, BUFFERS)` on a warm cache; times are the middle of three runs. A laptop
with one user is not production: compare the numbers with each other, not with a live site.

Also measured, all under 6 ms: the rest of the listing page, services search (with and
without city, category and words), sellers near a pincode, and the account pages (under
1 ms). Next after the five is the listing page's similar listings, about 4 ms (index 4).

## The five slowest

| #   | Query                                                          | Before    | Now    | Plan shape                                                                                                     | Fix                                                                                       |
| --- | -------------------------------------------------------------- | --------- | ------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Listing search, no city (newest)                               | 40.9 ms   | 3.2 ms | Was: sequential scan, join all 20,000 cover photos, sort full rows. Now: top-24 sort of ids, then read 24 rows | Done: the page is chosen from ids first. Index 1 below takes it to 0.4 ms                 |
| 2   | Listing search, common words, no city                          | 21.4 ms   | 9.4 ms | Same as 1, with `ILIKE` on six columns as the scan's filter                                                    | Done, as above. Index 1 takes the page to 0.2 ms; its count stays about 9 ms              |
| 3   | Listing search, price filter and price sort                    | 9.2 ms    | 2.3 ms | Same as 1, sorted by `coalesce(sale price, monthly rent)`                                                      | Done, as above. Index 3 takes it to 0.2 ms                                                |
| 4   | Listing search, words that match little (page and count, each) | 8 to 9 ms | 8 ms   | Sequential scan; no index covers the six text columns                                                          | Index 2 below: under 0.1 ms. A search with a city is already narrowed by the city indexes |
| 5   | Materials catalogue, no pincode                                | 6.2 ms    | 6.2 ms | Reads every active product, ranks and pages them                                                               | None: it needs the whole set to order it. The answer is cached for 60 seconds             |

Row 1 is not the usual search: the website sends a city by default,
and that search takes about 2.4 ms (4.8 ms before).

## Proposed indexes (not applied)

None of these is in a migration. Each was created on the throwaway database, measured with
the code above, and dropped. Sizes are at 20,000 listings.

1. Newest first, 808 kB. No city: 3.2 ms to 0.4 ms. Common words: 9.4 ms to 0.2 ms.

   ```sql
   create index listings_published_idx on estate.listings (published_at desc, id)
     where status = 'published';
   ```

2. Word search, 2.6 MB, and the dearest to keep up to date. Words that match little: 8 ms
   to under 0.1 ms for both the page and the count. Common words do not change.

   ```sql
   create index listings_text_trgm_idx on estate.listings using gin (
     title gin_trgm_ops, locality_public gin_trgm_ops, project_name gin_trgm_ops,
     sub_locality gin_trgm_ops, landmark gin_trgm_ops, pg_name gin_trgm_ops
   ) where status = 'published';
   ```

3. Price sort within sale or rent, 984 kB. Price filter and sort: 2.3 ms to 0.2 ms, its
   count 1.6 ms to 0.5 ms.

   ```sql
   create index listings_price_idx on estate.listings
     (purpose, (coalesce(sale_price_paise, monthly_rent_paise)), id)
     where status = 'published';
   ```

4. Similar listings on the listing page, 208 kB: 4 ms to 2 ms.

   ```sql
   create index listings_similar_idx on estate.listings (lower(city), purpose)
     where status = 'published';
   ```

At this size only index 1 and, once there are many listings, index 2 are likely to be felt.
A plain `create index` blocks writes while it builds, which takes under a second at this
size.
