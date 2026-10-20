# Competitor research

Three workbooks live in this directory. They are gitignored — desk research is an
input, not source, and a 100KB binary is not something anyone can review in a diff.

- `BUY N BUILD — Master Competitor Catalog & Market Intelligence Database.xlsx` ("A")
- `BuyNBuild_Master_Competitor_Database.xlsx` ("B")
- `Competitor Products & Price Range Master Database.xlsx` ("C", added 2026-09-05)

All three are AI-generated research over roughly 21 Indian construction platforms. A
and B are dated 2026-09-01 and share the same 29 sheet names — two attempts at one
document rather than two documents. C is later, larger, and differently shaped.

## Which to trust

**B.** It says what it is: a `Source` column reading `Claude Web Research` /
`Research Team`, and a banner on PRODUCTS_MASTER — _"Blank price = enquiry-only or not
shown to logged-out users. No price was estimated."_ Fourteen of its twenty-four product
rows have no price, accordingly.

**A is richer and less careful.** Seventy-four columns against nineteen, and a price on
every single row.

They disagree about the same product, on the same date, both marked `OBSERVED`:

| | JSW Fe550 TMT rebar |
|---|---|
| A | ₹54,900 / MT |
| B | ₹54,200 / MT |

The source A cites — `jswonemsme.com/product-detail/jsw-one-fe550-tmt-rebar` — is a real
page for a real product that **shows no price publicly at all**. So one of those figures
is wrong and neither can be checked from the URL given. A second evidence URL
(materialdepot.com) returns 403 to anything that is not a browser, so it cannot be
checked either.

A's README opens with an "Absolute Data Integrity Rule — NEVER fabricate or hallucinate".
Its price column does not keep that promise.

## The third workbook

C is the only one with any breadth: **801 distinct product names** across 1,106 rows,
against 38 in A and B combined. If the client wants a running start on his catalogue
rather than a blank page, this is the sheet to start from.

It is not clean, and it should not be imported as it stands:

- **Not every row is a product.** "Modular Kitchen Hardware" appears 47 times and
  "Natural Stone & Pavers" 40 — those are categories. The `Source Record` column
  agrees: about 130 rows are tagged `arch_crawl_Categories` or
  `arch_crawl_Navigation` rather than a product crawl.
- **215 distinct values in the Category column** for 801 products, roughly one per
  four. That is free text, not a taxonomy.
- **The same unverified prices.** The JSW rebar sits there at ₹54,900 — the figure
  contradicted by workbook B and absent from the page both cite.

So: useful for **names, brands and specifications** as a starting point for a human to
edit. Not for prices, not for categories, and not as a direct import.

## What these are good for

- **Product names, brands and specifications** — from C, which is the only workbook
  with enough of them to matter. See above.

  `CATEGORY_MASTER` is **not** a taxonomy, despite its name and despite an earlier
  version of this note saying so. Its 49 rows in A are seven competitors by seven
  depth levels: one single path traced per competitor from their homepage down to one
  leaf. It shows how each of them nests their menus. It is not a category tree and
  cannot be adopted as one.
- **A sanity check on our own prices.** Our seeded cement is ₹380/bag against their
  observed ₹375–₹395; our steel ₹54/kg against ₹48–₹53. Ours look sane. That is worth
  knowing and is all this is worth.
- **A map of the market** — `COMPETITORS`, `URL_MAP`, `COMPETITOR_DASHBOARD` — which is
  useful to the client rather than to the code.

## Imported, 2026-09-08 — 602 products, all inactive

A fourth workbook arrived — *Competitor Products & Price Range Master Database.xlsx*,
2,008 rows, larger than C and differently shaped. **601 product names from it are now in
`catalogue.skus`, every one with `is_active = false`**, so the client can review them in
the admin Products screen instead of starting from a blank page. Nothing reaches a
shopper until he activates it.

`sku_code` is prefixed `imp-` for exactly that reason. To undo the whole import:

```sql
DELETE FROM catalogue.skus WHERE sku_code LIKE 'imp-%';
```

The extraction is `backend/scripts/extract-research-catalogue.py`, the load is
`backend/scripts/import-research-catalogue.mjs`, and the reviewed output is
`imported-products.csv` in this directory. Rerunning is safe — the insert is
`ON CONFLICT DO NOTHING`.

### What was thrown away, and why

| | |
|---|---|
| 887 | **Fabricated.** Named "BuildersMART Product 1" … through 550, then the same under five other competitors. Every one brand `Various`, specification `Standard Spec`. Padding to reach a headline count of 2,008 |
| 293 | Duplicates of each other |
| 201 | Category headings and navigation crumbs |
| 24 | Services and property. Not materials |
| 1 | A category wearing a product's name |

**44% of that workbook is invented.** It is the same failure as workbook A's price
column, at four times the scale, and it is the reason nothing here is ever imported
active.

### Two things corrected on the way through

- **Prices were inside product names** — `JSW One Fe550 TMT Rebar 16mm Bundle
  (₹54,200/MT)`. That is the figure workbook B contradicts and the cited page does not
  show. Stripped from all of them — and from the `unit` column too, which held
  `₹54,900 / mt` rather than `mt` on 69 rows.
- **Their `Category` column files TMT rebar under "Building Materials"**, which put
  steel in the cement bucket. Category is now derived from the product name, with their
  column as a fallback only.

### Three defects found on first inspection, and fixed

Reviewing the loaded rows caught what the extraction missed:

- **69 units were price strings** — `₹ / tin`, `₹54,900 / mt`. The money is stripped;
  the unit remains.
- **An angle grinder and an angle valve were filed as steel**, because "angle" also
  names a steel section. Moved to hardware and plumbing.
- **One row was a service** — "Full-Stack Home Interior Design & Fitout", priced
  `₹4.5 lakhs starting 2bhk`. Deleted. 602 became 601.

Worth knowing why they surfaced: the counts all looked right, and the defects were
only visible when somebody read the actual rows.

### What still needs a human

- **82 rows have no brand.** They carry `Unbranded`, which is a to-do, not a fact.
- **Units are spelled three ways.** `sqft` (26), `sft` (17) and more are the same
  unit; `ton` (24) and `mt` (67) are not, and which one steel is sold in is a real
  decision, not a typo to fix.
- **GST is right for cement only.** 70 cement rows are 2800; the other 531 sit on the
  1800 default because nobody has confirmed the real rates. See the open GST item in
  `docs/product/TASKS.md` — this import makes it urgent rather than theoretical.
- **Some survivors are not sellable products.** "Caustic Soda" and "Bitumen VG-30"
  landed in cement; "Black Galaxy" and "Botticino Marble" are stone names. The review
  pass is where those die.

## What they are not good for

**No price, seller or product description from these files may reach the database.**
Names, brands and specifications were imported *inactive and for review* on
2026-09-08, per the section above — that is the only exception, and it exists because a
human approves every row before a customer sees it. The provenance supports nothing
stronger.

There is also no GST or HSN data in either workbook, so the open "GST rates need
confirming" item in `docs/product/TASKS.md` is untouched by them.
