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

- **The category taxonomy.** `CATEGORY_MASTER` (49 rows in A, 33 in B) and
  `MATERIAL_TAXONOMY` are a usable tree of Indian construction materials. This is the
  reusable part, and the reason to keep the files at all.
- **A sanity check on our own prices.** Our seeded cement is ₹380/bag against their
  observed ₹375–₹395; our steel ₹54/kg against ₹48–₹53. Ours look sane. That is worth
  knowing and is all this is worth.
- **A map of the market** — `COMPETITORS`, `URL_MAP`, `COMPETITOR_DASHBOARD` — which is
  useful to the client rather than to the code.

## What they are not good for

**Nothing in these files may be imported into `catalogue.skus`.** Not a price, not a
product, not a seller. The provenance does not support it.

There is also no GST or HSN data in either workbook, so the open "GST rates need
confirming" item in the root `TASKS.md` is untouched by them.
