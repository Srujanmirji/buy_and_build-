# Putting the first real materials shop live

For launch (compare and connect only: no orders, no payment). Production steps are done by the owner, never by tooling.
Written 19 Dec 2026 against the code at that date; if a screen or label differs, trust the screen and fix this file.

## 1. Before you talk to the shop

Ask them to have ready:

- PAN card photo, shop address, an address proof, GSTIN (only if they have one)
- the pincodes they deliver to (580020 must be one of them to show for Hubballi reviewers)
- 15 to 25 products with today's price **without GST** (they pick from our catalogue; they cannot add their own)

Message to send:

> Namaskara! Buy N Build is listing Hubballi building-material shops. Buyers see your prices and send you call-back
> requests. Free, no orders, no payment. Please keep ready: PAN card photo, shop address, GST number (if any), the
> areas/pincodes you deliver to, and 15-20 items with today's rate *without GST*. I'll sit with you for 15 minutes to
> fill it on the website. Dhanyavadagalu! App-store testers may send a test enquiry; if it doesn't look real, press
> Close. Check enquiries on the website once a day.

## 2. Shop applies (on the shop's phone, in a browser, at /seller)

1. Sign in with the owner's mobile number (OTP).
2. Selling type: Materials.
3. Identity (name, date of birth, Aadhaar, PAN, home address) and Business (name, address, GSTIN optional).
4. Delivery pincodes: list **580020** plus every other pincode they really serve. Matching is exact, there is no radius.
5. Products and prices: pick catalogue products, enter price without GST. The form shows "Buyers see about Rs X with GST".
6. Tick both boxes and submit.

## 3. You approve (Admin, KYC tab)

Check before pressing Approve:

- You have seen the shop (signboard or video call) and the PAN name matches the applicant
- The phone is the owner's own (it is OTP-verified)
- A GSTIN, if given, matches on the GST portal
- Prices are sane (a cement bag at Rs 36 is a typo) and the pincodes are realistic

Approve makes the shop and its prices live in one step. With the 19 Dec change (PR 369) no commission step is needed
while ordering is off. If the shop does not appear in step 4 after a minute, check Admin > Sellers: the shop should not
be Suspended or "Delivers nowhere yet". Once ordering is open, a shop marked "Needs a commission rate" also stays
hidden until a head admin enters 0 and presses Save rate.

## 4. Check it is live

Anonymous, on the website Materials page with pincode 580020 (and in the app):

- the shop is under "Sellers near you"
- its products show on the product seller lists, with the price including GST
- no phone number appears anywhere on those pages

## 5. Test an enquiry (only with the shop's consent)

1. From a second real phone that is not the shop's, sign in and set the pincode to 580020 (or another pincode the shop lists).
2. Send an enquiry to the shop. The consent text says name and phone are shared with the shop.
3. The shop signs in on the website and opens `/seller/enquiries`: the enquiry and a tap-to-call number are there.
4. The shop presses Mark called or Close.

No SMS or WhatsApp is sent. A push to the app is only for shops signed in to the app, and whether tapping it opens the
website is not checked, so do not rely on it. Tell the shop to open the website once a day.

## 6. Done when

- one real shop with 15 or more priced products shows at 580020 on web and app
- one test enquiry reached the shop's enquiries page
- the notes for store reviewers still match (see `docs/store/`)
