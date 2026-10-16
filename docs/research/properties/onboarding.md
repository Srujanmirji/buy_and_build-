# Onboarding — buyers, tenants, owners, builders

How people get an account on NoBroker, observed with REA's browser on 16 Oct 2026, signed out.
We stopped at the first screen of every flow: no phone number was entered, nothing was submitted.
NoBroker's `robots.txt` disallows `/on-boarding/` and `/profile/`, so those were not visited;
everything here appears on ordinary public pages. MagicBricks and 99acres block automated
browsers (see their files).

## The rule NoBroker follows: no sign-up page

There is no "create account" form anywhere. **One pop-up, one field: the phone number.** It
appears only when a visitor does something that needs an identity, and its words change to match
what they were trying to do:

| What the visitor clicked | Pop-up headline | Button | Three promises on the left |
|---|---|---|---|
| **Log in** (header) | Login / Sign up | Continue | Zero brokerage · Thousands of new listings daily · ₹100 Cr+ brokerage saved monthly |
| **Contact** on a listing | Get Owner Details | Get Owner Details | 100% genuine owners · Zero brokerage · New listings every day |

- The URL gains `#signup-login`, so the pop-up survives a refresh and the back button closes it.
- Country code is fixed to +91 with a flag; only the 10 digits are typed.
- Fine print: *"By clicking Continue, you agree to subscribe to NoBroker services, including
  updates and communications…"* — marketing consent is bundled into signing in.
- The visitor never leaves the listing. After the code, the page they were on simply continues.

Evidence: ev_fd300e3e679aeeb8307e8f04894e9402936a5a7631130a65ce2026aa2500e162 (header login),
ev_00f4b9fd3f7a2102404265a7ab75a7781a50b105b65139905376d2b55b64b545 (contact on a sale listing).

## Buyer and tenant onboarding
Browsing, filtering, the listing page, map and photos all work **without an account**.
Identity is asked for at exactly three moments: contacting an owner, shortlisting, and saving a
search. There is no profile to fill in first. Plans (₹1,649–5,999) are sold after the free
contacts run out, not at sign-up.

## Owner onboarding
The posting form (`/list-your-property-for-rent-sale`) *is* the sign-up: name, email, phone,
city, WhatsApp opt-in, property type and ad type on one screen, then "Start Posting Your Ad For
FREE". A missed-call number is offered for people who would rather not type. Listings go live
"after verification". Paid plans are offered afterwards, not as a gate.

## Builder onboarding
NoBroker does not let builders self-serve. The homepage has a **"Business Assist Plan for
Builders — Get in touch with us to sell or rent your projects"** banner, an **Enquire Now** link
and a builder phone number. Project pages are created by NoBroker's team, not by the builder.
(The builder city picker is at `/builder-list?action=builderCitySelect`.)

99acres and MagicBricks, by public accounts, sell builders self-serve advertising packages and
project pages — builders are core paying customers there. Not observed directly.

## Agent onboarding
None — NoBroker is owner-only, and its listings carry a "Listed by Broker" report button to keep
agents out. MagicBricks and 99acres welcome agents as paying advertisers.

---

## Us, today
| | NoBroker | Us |
|---|---|---|
| Sign-in | phone + code in a pop-up, where the visitor is | phone + code on a separate `/auth` page, then return via `?redirect=` |
| When identity is asked for | contact, shortlist, save search | contact, checkout, account, sell |
| Profile questions | none up front | an onboarding step after the first sign-in |
| Owner posting | the form is the sign-up | sign in → finish onboarding → agent/seller application → listing form |
| Builders | sales team creates project pages | "Builder Representative" agent type exists; no projects |
| Consent | marketing bundled into sign-in | cookie choices are separate; WhatsApp checkbox does nothing yet |

## What to take
1. **Sign in where the visitor is.** Turn `/auth` into a pop-up that can open over any page, with
   wording that matches the action ("Sign in to see the owner's number"). Keep `/auth` for direct links.
2. **No questions before value.** Ask for a name when it is first needed (posting, ordering), not
   right after the first code.
3. **Owners post first, verify after.** Let the listing form start with phone + city + purpose, save
   a draft, and send it to moderation; ask for ownership proof before it goes live, not before typing.
4. **Builders: assisted first, self-serve later.** At launch our team creates project pages for the
   first builders (as NoBroker does). Add a self-serve builder dashboard once there are builders
   asking for one.
5. **Do not bundle consent.** India's DPDP Act expects consent that is specific and separate.
   Ask for WhatsApp or marketing messages with their own unticked choice — it is also more honest
   than NoBroker's fine print.
