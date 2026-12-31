# Query counts on the main reads

How many SQL statements each main read sends, and how long the API took to answer.

**These are not live numbers.** Measured on 30 December 2026 on one laptop (Apple M5, 10
cores, 16 GB, macOS 27.3, Node 24, PostgreSQL 18) with a throwaway local database, no Redis
and one client sending one request at a time. Compare the reads with each other, not with a
live site. For the slowest statements on a much larger database see
[SLOW_QUERIES.md](SLOW_QUERIES.md).

## Data

About 200 listings (four photos each), 100 products, 100 businesses (each with an expert
profile), 50 projects, 200 accounts, 20 orders of three lines, and 30 or more leads and
notifications for the signed-in test account, and one pincode.

## How it was measured

- The API routes themselves, not the server-rendered pages. The page named in each row is
  taken from the website's code; a page may make other calls too.
- Statements: a temporary wrapper around the Postgres driver's query call, kept outside the
  repository, logged every statement a request sent. Transaction statements would count.
  Signed-in reads include the session lookup.
- Times: 10 requests after one warm-up, on the API without the wrapper, timed by the caller
  until the whole answer had arrived.
- A statement that runs once per row shows as a count that grows with the rows, or as one
  statement repeated. Most reads were also run on the small end-to-end seed (one or two rows
  in most lists), and their counts were the same on the data above. "Rows returned" is the
  first list in the answer; "-" means none or a single record.
- With Redis, a cached public read sends no statement on a hit; these are the uncached counts.

## Public reads

| Read                               | `GET`                                                                  | Statements | Median ms | Slowest ms | Rows returned |
| ---------------------------------- | ---------------------------------------------------------------------- | ---------: | --------: | ---------: | ------------: |
| Home: property strip               | `/v1/listings/search?limit=24`                                         |          2 |       6.6 |        9.0 |            24 |
| Home: materials strip              | `/v1/catalogue/skus?pincode=580020&inStock=true&limit=4`               |          4 |       4.5 |        5.7 |             1 |
| Home: Premium banner               | `/v1/premium`                                                          |          1 |       1.9 |        2.0 |             - |
| Property search, city              | `/v1/listings/search?city=Hubballi`                                    |          2 |       7.0 |        7.9 |            24 |
| Property search, filters and words | `/v1/listings/search?city=Hubballi&purpose=rent&q=flat&sort=price_asc` |          2 |       8.6 |       10.1 |            24 |
| Property detail (4 photos)         | `/v1/listings/public/QC-100`                                           |          5 |       4.1 |        5.0 |             - |
| Property detail: similar           | `/v1/listings/public/QC-100/similar`                                   |          2 |       8.0 |       11.3 |             6 |
| City page                          | `/v1/listings/places/hubballi`                                         |          3 |       8.2 |        9.6 |            24 |
| Catalogue list                     | `/v1/catalogue/skus?pincode=580020`                                    |          4 |       7.0 |        9.7 |           100 |
| Catalogue filters                  | `/v1/catalogue/facets`                                                 |          5 |       6.8 |        8.1 |            22 |
| Catalogue categories               | `/v1/catalogue/categories`                                             |          1 |       1.8 |        1.9 |            22 |
| Product                            | `/v1/catalogue/skus?codes=CEM-E2E&limit=1`                             |          4 |       2.9 |        4.1 |             1 |
| Product: sellers                   | `/v1/catalogue/skus/TMT-E2E/sellers?pincode=580020`                    |          1 |       2.6 |        3.5 |             1 |
| Product: options                   | `/v1/catalogue/skus/CEM-E2E/options`                                   |          1 |       1.9 |        2.1 |             - |
| Professionals list (directory)     | `/v1/providers/search?city=Hubballi`                                   |          3 |       2.7 |        3.7 |            24 |
| Professionals: category counts     | `/v1/providers/category-counts?city=Hubballi`                          |          1 |       2.3 |        2.7 |             2 |
| Professional page (directory)      | `/v1/providers/SRV-2026-000901`                                        |          1 |       1.9 |        2.0 |             - |
| Services catalogue                 | `/v1/services/catalogue`                                               |          2 |       2.5 |        2.8 |           136 |
| Experts list                       | `/v1/services/experts`                                                 |          2 |       2.9 |        4.2 |            12 |
| Expert page                        | `/v1/services/professionals/SRV-2026-000902`                           |          6 |       3.0 |        4.4 |             - |
| Projects list                      | `/v1/projects/search?city=Hubballi`                                    |          2 |       4.7 |        5.2 |            24 |
| Project page                       | `/v1/projects/public/PRJ-2026-000901`                                  |          4 |       5.0 |        6.9 |             1 |
| Builders list                      | `/v1/projects/builders`                                                |          2 |       2.7 |        3.6 |             2 |
| Builder page                       | `/v1/projects/builders/agent-homes`                                    |          4 |       6.5 |        7.1 |            50 |

## Signed-in lists

| Read                     | `GET`                                          | Statements | Median ms | Slowest ms | Rows returned |
| ------------------------ | ---------------------------------------------- | ---------: | --------: | ---------: | ------------: |
| Who am I                 | `/v1/auth/me`                                  |          2 |       2.2 |        2.8 |             - |
| My listings              | `/v1/listings`                                 |          3 |       4.4 |       52.1 |            31 |
| Shortlist                | `/v1/listings/shortlist`                       |          3 |       5.9 |        7.6 |            32 |
| Saved searches           | `/v1/listings/saved-searches`                  |          2 |       5.5 |       18.3 |            10 |
| My requirements          | `/v1/listings/requirements/mine`               |          2 |       3.3 |        5.6 |             4 |
| Buyer requirements board | `/v1/listings/requirements`                    |          4 |       4.1 |        4.6 |            20 |
| Contacts I opened        | `/v1/contact-reveals`                          |          5 |       3.4 |        3.8 |            31 |
| Leads received           | `/v1/contact-reveals/received`                 |          7 |       3.7 |        5.9 |            62 |
| Lead counts              | `/v1/contact-reveals/received/counts`          |          6 |       3.0 |        3.4 |            31 |
| Notifications            | `/v1/notifications`                            |          3 |       2.5 |        2.9 |            20 |
| My orders                | `/v1/orders`                                   |          4 |       4.2 |        5.0 |            21 |
| My service businesses    | `/v1/providers/mine`                           |          2 |       3.1 |        3.4 |             1 |
| Interest in my business  | `/v1/providers/mine/SRV-2026-000901/interests` |          3 |       3.5 |        3.8 |             1 |
| Support tickets          | `/v1/support/tickets`                          |          2 |       2.4 |        2.7 |             1 |
| Service workspace        | `/v1/services/workspace`                       |         12 |       5.5 |        6.3 |             1 |
| My projects              | `/v1/projects/mine`                            |          5 |       8.9 |       11.5 |            52 |
| Agent profile            | `/v1/referral/agents/me`                       |          2 |       2.2 |        2.4 |             - |
| Seller products          | `/v1/seller/products`                          |          5 |       6.8 |        7.7 |            50 |
| Seller orders            | `/v1/seller/orders`                            |          7 |       3.1 |        3.5 |            20 |
| Seller enquiries         | `/v1/seller/enquiries`                         |          5 |       2.5 |        3.0 |             1 |
| Seller statement         | `/v1/seller/statement`                         |          6 |       3.1 |        3.9 |             1 |

## What this shows

No statement was seen running once per row. Where the property detail sends the same
statement twice, it is for two different kinds of media, however many files there are.

The data above did not grow these reads past one or two rows, so their counts do not show
how they behave with many: the project page, the expert page, my service businesses, support
tickets, the service workspace, seller enquiries and the seller statement.
Those seven are asked for 2 rows and for 15 in
`apps/api/src/modules/query-count.integration.test.ts`, which fails if the counts differ.
