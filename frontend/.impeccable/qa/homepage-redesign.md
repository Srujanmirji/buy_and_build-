# Buy N Build homepage redesign — verification

Approved direction: 16 October 2026. White and mist surfaces, navy type, restrained orange actions, Inter typography, 1280px container, architectural hero and overlapping marketplace search.

## Implemented

- Supplied golden-hour architecture image copied to `frontend/public/hero-architecture.png` without visual changes; current logo retained.
- Responsive header, mobile menu, URL-backed search and correct property/material/service query parameters.
- Marketplace category doors, 3-column property listings and 4-column product/provider grids.
- Independent loading, empty, error/retry and populated states, explicit missing-photo treatment, working shared cart and minimum order quantities.
- Compact contact controls: locked props contain no phone; only the authenticated reveal response unlocks a phone. Pending reveals disable their control.
- Demo construction-finance placement, existing house promotion, membership configuration, labelled mobile preview and compact footer.
- Keyboard focus, reduced-motion rules, 44px controls and contrast-safe orange actions. Typing search updates the URL without resetting scroll.

## Verification

- `pnpm lint`: passed across all five packages with lint tasks.
- `pnpm --filter @buybuild/frontend build`: passed, including TypeScript. Vite still reports the main bundle above its 500 kB advisory threshold.
- Frontend Vitest suite: 431 tests passed in 58 files.
- Browser checks: 375, 430, 768, 1024, 1280, 1440 and 1920px; document and body widths equal viewport width at every size.
- Browser keyboard pass: 100 Tab presses covered the full homepage and wrapped to its start; every focused control had visible styling.
- Browser search: material query reaches `/materials?search=Cement`; input retains focus and scroll while changing the URL.
- Browser console: no errors during final homepage verification.
- Main colors: muted text on mist 4.83:1; muted text on white 5.10:1; orange text on peach 5.09:1. Dark CTA ink is used to keep orange default/hover states accessible.
- Impeccable detector: no findings. Independent code review: no remaining actionable findings; dropdown toggle race fixed and regression-tested.
- Captures: `homepage-desktop.png` (1280px), `homepage-desktop-full.png`, `homepage-mobile.png` (375px).

## Content boundaries

No backend, API contract or dependency changes were made for this redesign. Existing uncommitted changes were preserved. The provided path contains the architectural hero, not a full-page UI reference; the remaining layout follows the confirmed written brief. No verified partner data or live app-store URLs are configured, so those claims and links are omitted. The current premium API supplies price/trial configuration but no implemented benefit entitlements; no material discounts, priority support, early access or unlimited contact claims are advertised. Actual listing/provider photographs absent from the API use a labelled neutral fallback. Data returned by the local backend includes test-titled listings; this work did not create or modify that inventory.
