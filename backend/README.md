# backend

Build order is set in [AGENTS.md](../AGENTS.md): `schema.sql` → `openapi.yaml` →
`packages/contracts` → api.

| Step               | State                                                     |
| ------------------ | --------------------------------------------------------- |
| `schema.sql`       | **Done** — first slice: identity, geo, estate, trades, referral |
| `openapi.yaml`     | Not started                                               |
| `packages/contracts` | Not started                                             |
| api                | Not started                                               |

Materials orders, ads, and subscriptions are deliberately out of the first
slice. They land once this one is proven end to end.

## Applying the schema

```bash
psql "$DATABASE_URL" -f backend/schema.sql
```

Needs Postgres 16 with PostGIS. `schema.sql` creates the database once; every
change after the first apply goes through drizzle-kit migrations, not by
editing that file.

## Testing it

```bash
pnpm --filter @buybuild/backend test
```

Runs the ledger and listing rules against PGlite — Postgres in WASM, so no
database or Docker is needed. PGlite has neither PostGIS nor citext, so both
are stubbed: the geography columns, GiST indexes, and case-insensitive email
uniqueness are **not** covered and still need a real Postgres to verify.

## Reference data

### India Post office dataset

`india_post_offices.csv` — **gitignored**, 23 MB. Download it rather than
committing it; it is public reference data and re-downloadable.

|                          |                      |
| ------------------------ | -------------------- |
| Rows                     | 165,627 post offices |
| Unique pincodes          | 19,586               |
| States / UTs             | 37                   |
| Delivery offices         | 157,901              |
| Non-delivery offices     | 7,726                |
| Rows missing coordinates | 12,613               |

Columns: `circlename, regionname, divisionname, officename, pincode,
officetype, delivery, district, statename, latitude, longitude`

Two columns matter more than they first appear:

- **`latitude` / `longitude`** make distance-based delivery pricing possible for
  first-party orders, instead of hand-maintaining zone tables per district.
- **`delivery`** (Delivery / Non-Delivery) identifies the 7,726 offices that
  receive no deliveries — real data for "we don't serve this pincode" rather
  than a guess.

Import notes for whoever writes the loader:

- Keep `pincode` as **text**, not an integer. Do not open the file in Excel or
  LibreOffice and re-save it; spreadsheet apps strip leading zeros and rewrite
  quoting.
- A pincode covers multiple post offices, so expect duplicates. De-duplicate to
  a unique `pincode → district, state` mapping.
- `latitude` / `longitude` use the literal string `NA` for missing values, not
  an empty field. Handle before casting to numeric.
- Load with `COPY … FROM … CSV HEADER`; no parser needed.
