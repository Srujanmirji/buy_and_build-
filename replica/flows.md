# Flows

Observed on Square Yards [O] or assumed for Buy N Build [A]. Click counts are for our
build. Each one is the count to beat.

```
F01 Buyer searches a city
    S01 landing → choose tab, city, locality, type, budget → Search → S02 results
    clicks: 2 (tab is optional, Search) · edge: no listings in city, API down, stale shared link
F02 Buyer narrows results
    S02 → sidebar filter (desktop) / Filters drawer (mobile) → URL updates → server re-runs search
    edge: filter empties the list → empty state with Clear filters
F03 Buyer opens a listing and asks for contact
    S02 card → S03 detail → "Show contact" → sign in if needed → POST /leads/reveal
    edge: locked (phone absent from payload), owner subscribed (public), viewer subscribed
F04 Buyer compares
    S02/S03 "Compare" on up to 3 → S06 compare table · edge: 4th pick refused, listing removed
F05 Buyer saves and returns
    S02 "Save search" → stored → landing shows saved searches and recently viewed
F06 Owner lists a property
    S01 "Post Property" → S05 guided flow (exists)
F07 Buyer checks affordability
    nav Tools → S07 EMI / affordability / price per sq ft → back to S02 with a budget
```
