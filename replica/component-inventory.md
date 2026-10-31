# Component inventory

Built from the reference image and the screens Square Yards showed. "exists" = already in
`apps/web/src/features/properties`.

| component | variants / states | screens | status |
| --- | --- | --- | --- |
| PropertyHeader | full, compact-on-scroll; mega menu open/closed; mobile drawer | all | exists, gains compact state and new labels |
| PropertyMegaMenu | per section; keyboard open/close | all | exists |
| PropertySearchPanel | tabs Buy/Rent/New Launch/Commercial/Plots/Projects; mobile "More filters" | S01, S02 | exists, gains tabs |
| Quick pills | pressed / unpressed | S01, S02 | exists |
| PropertyCard | grid, list; for sale/rent badge; verified; shortlist heart; compare toggle | S01, S02, S03 | exists, gains list layout + compare |
| Results toolbar | count, sort, grid/list toggle, save search | S02 | new |
| Filter sidebar / drawer | desktop sticky aside; mobile `<dialog>` | S02 | new |
| Breadcrumbs | — | S02, S03 | new on S02 |
| Pagination | prev/next + numbered, disabled ends | S02 | new |
| List states | skeleton, empty, error + retry, populated | S01, S02, S06 | exists on S01 |
| ListingGallery | inline, full-screen viewer with arrows and Esc | S03 | exists, gains viewer |
| ListingPriceCard / seller panel | locked, unlocked, public | S03 | exists |
| Compare table | 0 / 1–3 items | S06 | new |
| Calculator | EMI, affordability, price per sq ft | S07 | new |
| Honest unavailable state | — | insights, projects, map | exists pattern |
