# Buy & Build — PRD

**One-liner:** A marketplace where people building or renovating in Indian cities can find properties, verified tradespeople, and construction materials in one place.

**For:** Homeowners, small builders and contractors across India, starting with Hubballi–Dharwad and expanding nationally. Plus the sellers on the other side — property owners, plumbers, electricians, and material suppliers who need a lead pipeline.

**Success looks like:** A buyer can go from landing on the site to seeing a verified provider's phone number in under 60 seconds, and 20% of active providers convert to a paid plan within 90 days.

---

## In scope (v1)

- Sign up and verify identity with a phone number and OTP
- Get approved as a seller by submitting Aadhaar and PAN for verification
- Post a property listing or a service profile, with photos and locality
- Search and filter listings by locality, category, price and distance
- Reveal a provider's contact — free if the provider subscribes, or from the buyer's monthly quota
- Subscribe to a buyer or provider plan and manage billing
- Browse and order construction materials, with a cart and scheduled site delivery
- Enter an agent referral code while posting a listing; the agent earns on every approved listing
- See prices and delivery charges that vary by state and district
- Services: expanded directory/contact reveal, private work requests and provider quotes, package booking and niche job progress (approved 31 October 2026)
- Completed-job customer reviews, private request threads and attachments; customer-approved repair variations and construction milestones
- Service payments go directly to providers. Customer reports/provider acknowledgements do not represent BuyNBuild settlement.

## Out of scope

- **General-purpose chat.** Services have private request threads; unrestricted marketplace messaging remains out of scope.
- **Automated delivery routing, driver apps, live tracking.** Belongs with Materials.
- **Unverified reviews.** Services accept one customer review per completed job. Reviews without a qualifying transaction remain out of scope.
- **Home loans, insurance, EMI calculators, or any financial product.** Regulated, and not the core loop.
- **Kannada or Hindi localisation.** English only at launch. Adding i18n later is real work but not architectural.

> This is the most important section in the file. Without it the AI will keep inventing features you never asked for.

---

## Commercial model

Added 2026-08-12 after client direction. See DECISIONS.md for the reasoning.

**Two kinds of seller.** BNB is a marketplace _and_ a first-party seller. Third-party sellers set the price and delivery charge on their own listings. BNB sets both on its own products and may vary them by state or district. Internally BNB is a seller row flagged `is_first_party`, so both cases resolve through one lookup: `(seller, product, region) → price`.

**Geography is national.** Pan-India is the target, launching city by city. The India Post dataset (165,627 offices → 19,586 pincodes, 37 states, with coordinates and a delivery/non-delivery flag) is the source of truth for pincode, district and state. Coordinates make distance-based delivery pricing possible for first-party orders rather than hand-maintained zone tables.

**Agent referrals are acquisition spend.** The code is asked on the listing form. Every approved listing quoting a valid code pays the agent 400 points (₹400) — per listing, with no cap per person and no new-versus-existing distinction. An agent cannot earn from their own listings. Credited on approval, never on submission.

This is a cost, not revenue — revenue arrives when the referred seller subscribes. At the 20% conversion target above, ₹400 per referred person implies ₹2,000 per paying subscriber.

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

### Added 2026-08-12 — referral economics

- [ ] **What does a seller subscription cost, and how long do they stay?** Without these two numbers nobody can say whether ₹400 per listing is sustainable. At 20% conversion it implies at least ₹2,000 per paying subscriber, and more once repeat listers are counted.
- [ ] **Should there be any cap on what one referred person can cost?** Per-listing payment is unbounded: ten listings from one referred user is ₹4,000 for one relationship. The ledger already records who posted, so a cap is a rule change rather than a rebuild.
- [ ] **What happens to a removed agent's accrued balance?** Currently preserved and frozen, settled by a human. Forfeiting it invites disputes; paying it invites abuse.
- [ ] **Does `stop redemption` freeze earning too, or only withdrawal?** Currently withdrawal only — points keep accruing.
- [ ] What is the withdrawal threshold? Currently a 2,000-point placeholder, admin-editable.

### Added 2026-08-12 — pan-India rollout

- [ ] **Which state launches first?** Pan-India as a goal is fine; for materials it means recruiting verified sellers per region before it means anything. Cement and steel do not ship economically across states.
- [ ] **Is delivery charge flat per region, or does it scale with weight?** One bag of cement and 200 bags to the same pincode are different vehicles. Zone × weight-slab is the industry norm.
- [ ] **One delivery charge per order, or per seller?** A cart spanning two depots is two trucks.
- [ ] Is there a free-delivery threshold?
- [ ] **Does first-party inventory get ranking preference over third-party sellers?** Competing with your own sellers is a known marketplace tension; better decided than discovered.
- [ ] GST across state lines: same-state is CGST+SGST, interstate is IGST. Invoicing must derive this from seller and buyer state. Confirm with an accountant before invoicing goes live.
