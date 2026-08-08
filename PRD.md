# Buy & Build — PRD

**One-liner:** A marketplace where people building or renovating in Indian cities can find properties, verified tradespeople, and construction materials in one place.

**For:** Homeowners, small builders and contractors in Indian tier-2 cities, starting with Hubballi–Dharwad. Plus the sellers on the other side — property owners, plumbers, electricians, and material suppliers who need a lead pipeline.

**Success looks like:** A buyer can go from landing on the site to seeing a verified provider's phone number in under 60 seconds, and 20% of active providers convert to a paid plan within 90 days.

---

## In scope (v1)

- Sign up and verify identity with a phone number and OTP
- Get approved as a seller by submitting Aadhaar and PAN for verification
- Post a property listing or a service profile, with photos and locality
- Search and filter listings by locality, category, price and distance
- Reveal a provider's contact — free if the provider subscribes, or from the buyer's monthly quota
- Subscribe to a buyer or provider plan and manage billing

## Out of scope

- **Materials marketplace.** No catalog, cart, checkout, inventory, delivery or GST invoicing in v1. This is roughly as much work as everything above combined, and it depends on a payments layer that hasn't been proven with real money yet. Ships as v2.
- **In-app chat or messaging.** Contact reveal hands over a phone number; the conversation happens off-platform. Chat is a moderation and support burden we can't carry at launch.
- **Multi-city launch.** One city, properly, with real locality data. Expansion is a v2 concern.
- **Automated delivery routing, driver apps, live tracking.** Belongs with Materials.
- **Ratings and reviews.** Tempting, but meaningless with no transaction history and easily gamed at low volume. v2.
- **Home loans, insurance, EMI calculators, or any financial product.** Regulated, and not the core loop.
- **Kannada or Hindi localisation.** English only at launch. Adding i18n later is real work but not architectural.

> This is the most important section in the file. Without it the AI will keep inventing features you never asked for.

---

## Constraints

- **Platform:** Responsive web (primary) + React Native app for iOS and Android
- **Offline:** Not required. Assume 4G, optimise for slow connections.
- **Auth:** Phone number + OTP. No password. Email optional, for receipts only.
- **Data:** Own backend — Node/Express + PostgreSQL on Railway. Razorpay for payments, third-party KYC provider for verification.
- **Deadline:** None fixed. Phased: v1 foundation + services, then properties, then materials.

## Non-negotiables

Things that must not change without an explicit DECISIONS.md entry:

- **Money is integer paise.** Never a float, never rupees in the data layer.
- **No raw Aadhaar numbers or document images are ever stored.** Verification token and masked last-4 only.
- **A locked contact number is absent from the API response.** Never sent and hidden client-side.
- **Payment state comes from webhooks**, never from the client redirect.
- **A module only queries its own database schema.** Cross-module access goes through service interfaces.
- **Filter and search state lives in the URL**, not component state.

---

## Open questions

Resolve these before starting. An AI asked to build around an open question will pick an answer for you and never mention it.

- [ ] Which KYC provider — DigiLocker direct, or Signzy / HyperVerge / Karza / IDfy? Affects cost, integration time and legal posture.
- [ ] Plan tiers: how many, at what price, and how many contact reveals per period?
- [ ] Does a provider plan make their contact public on _all_ their listings, or per listing?
- [ ] Launch city confirmed as Hubballi–Dharwad? Locality dataset sourced how — purchased, built manually, or crowdsourced?
- [ ] Service lead routing: buyer picks one provider, or the enquiry broadcasts to several?
- [ ] What happens to live listings when a provider's subscription lapses — contact reverts to gated, or listing pauses entirely?
- [ ] Who moderates listings at launch, and what's the target review turnaround?
