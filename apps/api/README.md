# backend

Build order is set in [AGENTS.md](../../AGENTS.md): Drizzle schemas and migrations →
`packages/contracts/openapi.yaml` → `packages/contracts` → api.

| Step                 | State                                                           |
| -------------------- | --------------------------------------------------------------- |
| Drizzle schema       | **Done** — first slice: identity, geo, estate, trades, referral |
| `packages/contracts/openapi.yaml`       | **Done** — first authentication slice                           |
| `packages/contracts` | **Done** — generated TypeScript types and Zod schemas           |
| api                  | **In progress** — Express and Drizzle schemas complete          |

Materials orders, ads, and subscriptions are deliberately out of the first
slice. They land once this one is proven end to end.

## Generating API contracts

```bash
pnpm gen:contracts
```

The generated files live in `packages/contracts/generated`. Never edit them
directly; change `packages/contracts/openapi.yaml` and regenerate instead.

## Running database migrations

```bash
pnpm db:migrate
```

The command reads `apps/api/.env`, prefers `DATABASE_PUBLIC_URL` when running
locally, and otherwise uses `DATABASE_URL`.

## Testing it

```bash
pnpm --filter @buybuild/backend test
```

Applies the real Drizzle migrations to an empty PGlite database, then runs the
ledger, listing, location, and identity rules against the migrated schema. No
database or Docker is needed.

## Reference data

### India Post office dataset

`scripts/india_post_offices.csv` — **gitignored**, 23 MB. Download it rather than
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
