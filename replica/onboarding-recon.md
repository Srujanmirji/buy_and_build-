# Provider and expert onboarding reference observations

Inspected 7 November 2026. Scope: public onboarding entry points, no competitor account creation or OTP submission.

## Go BuildMart

https://gobuildmart.com/ exposes Become a Service Provider, opening Add Service Provider with name, contact number and email. This was verified through the installed REA 6.8.0 CLI using a temporary Brave profile, dismissing the location popup and opening the modal without submitting it.

REA evidence: `ev_f0db967a5824facd0908ccb40542204727124e79fd62dc3a04c569dca352d3ad`. All declared actions completed. The final accessibility capture names the three fields and Cancel/Submit/Close buttons. Browser cleanup reported terminated-owned-process. Network bodies and credential values were not requested.

The public expert panel at https://advisor.gobuildmart.com/ was inspected separately with browser tools. Create account exposes name, email, mobile, professional title, country/state/city/pincode, password/confirmation and Send OTP. Later authenticated onboarding remains unknown. These observations are browser evidence, not REA analysis of the full expert app.

## Justdial

https://www.justdial.com/ was visited; the browser returned an HTTP/2 protocol error. The official public https://www.justdial.com/Free-Listing page was readable through the web source and describes three stages: account creation by mobile, business details (name/address/hours/photos), category selection. No claim is made about authenticated later screens.

## BuyNBuild implementation decisions

- Reuse BuyNBuild's account sign-in and account contact settings, avoiding a separate password or contact database.
- Offer two roles and four guided steps: business, service area, professional details, review.
- Use live catalogue categories, contract-defined expert roles and existing profile fields. Providers and experts both save professional profiles.
- Validate with generated request schemas; show a public profile preview and require explicit confirmation.
- Keep bounded drafts in account-scoped sessionStorage. Resume existing businesses and retain created IDs across profile failures.
- Publish real listings and profiles through existing authenticated API endpoints. Verification is separate. Prices, portfolio photos and availability continue through the existing workspace after creation, rather than collecting fields with no persistence.
- Preserve BuyNBuild theme tokens, typography, header and service directory design.

## Verification limits

REA local browser scenarios encountered initial navigation/overlay failures and did not establish end-to-end local success. The actual local expert publish was verified separately using the browser tools against the isolated PGlite preview API: Preview Expert Studio, Civil Engineer, video/chat, Hubballi; completion receipt confirmed the saved professional profile at 390px viewport width. The temporary preview auth helper lives outside the product repository.

All 37 services frontend tests, frontend type checking and repository lint passed. No live production database migration, production onboarding account, external enquiry, deployment or push was performed.
