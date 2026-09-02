# Competitor research

Two workbooks live in this directory. They are gitignored — desk research is an input,
not source, and a 100KB binary is not something anyone can review in a diff.

- `BUY N BUILD — Master Competitor Catalog & Market Intelligence Database.xlsx` ("A")
- `BuyNBuild_Master_Competitor_Database.xlsx` ("B")

Both are AI-generated research over roughly 21 Indian construction platforms, dated
2026-09-01, with the same 29 sheet names. They are two attempts at one document rather
than two documents.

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
