# 99acres — what is publicly known

**Evidence quality: secondhand.** 99acres' CDN (Akamai) returned *Access Denied* to REA's browser
on 16 Oct 2026 (evidence ev_3e34966c51e227169658395f89d91edba9a9fcdf5c2229ab79275f855f306659).
We did not try to get around the block. What follows comes from search-result summaries of
99acres' own help and FAQ pages, app store text and third-party write-ups.

## The model
Info Edge's portal (the Naukri group). Like MagicBricks it serves **owners, agents and builders**;
revenue is paid listing packages and builder advertising. Owners post free; **buyer and tenant
enquiries are passed to the owner free** — they don't charge seekers to contact.

## Buy
- City pages with counts ("15,367+ residential plots in Bangalore") and pages per property type —
  the same SEO-page idea as NoBroker.
- **Dedicated RERA pages** ("RERA registered projects in India / Delhi"). Project listings show the
  RERA badge and registration number.
- **Locality layer:** price trends, ratings and reviews by residents, similar localities, a map
  of nearby civic amenities.
- Listing fields (per third-party data docs): title, description, price and price per sq ft,
  brokerage, carpet area, bedrooms, bathrooms, balconies, floor, facing, furnishing, amenities,
  locality, RERA ID, images, dealer details.

## Rent
- The same search and listing structure with rent fields. Enquiries go to the owner free.

## Sell / post
- Owners get **free listings** — one or two depending on which of their pages you read (the FAQ
  says two and is probably more current). After that, upgrade or contact sales.
- **Free verification:** the team checks photos and details on location, and a **"Verified"**
  sticker goes on the listing. 99acres claims verified listings get up to **80% more responses**.
- Paid packages ("premium from ₹899 onwards"): top slots, an expert-written description, email
  promotion to buyers, a relationship manager.
- **Owner dashboard (My99acres):** a **"Viewed Contact"** tab lists the logged-in users who opened
  your number; a **"Queries"** tab lists users who enquired. The owner sees who is interested.

## What users complain about (individual accounts)
- Paid premium listings with no genuine leads.

**Lesson for us:** two things worth copying cheaply. A *free* verification visit that earns a
badge (we already have `is_verified` and a moderation queue). And showing owners **who** revealed
their number. We already count reveals per listing (`phone_reveal_count`) but don't show it.

## Sources
- [Post free property ads](https://www.99acres.com/post-property)
- [FAQ: can I post my property for free?](https://www.99acres.com/faq/can-i-post-my-flats-apartments-house-home-property-free.html)
- [FAQ: when free listings are used up](https://www.99acres.com/faq/how-can-i-post-my-property-advertisement-in-case-all-my-free-listings-are-used-or-my-advertisement-subscription-has-expired.html)
- [How to sell your home on 99acres](https://www.99acres.com/articles/using-99acres-to-sell-your-property.html)
- [How to use My99acres](https://www.99acres.com/articles/how-to-use-my99acres-effectively.html)
- [Listing packages](https://www.99acres.com/do/buyourservices?userClass=A&ownerCommerce=false)
- [RERA registered projects in India](https://www.99acres.com/rera-registered-projects-in-india-ffid)
- [App listing summary (mwm.ai)](https://mwm.ai/apps/99acres-property-search/781765588)
- [Listing fields (anysite.io data docs)](https://docs.anysite.io/api-reference/acres99/acres99properties.md)
- [Trustpilot reviews](https://www.trustpilot.com/review/99acres.com)

These links came from search results; the pages themselves were not opened.
