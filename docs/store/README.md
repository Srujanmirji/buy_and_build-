# Putting Buy N Build on Google Play

Start here. The other files in this folder are what you copy and paste. Checked against the app's code and Google's own help pages on 23 December 2026.

**We launch on the website and Google Play first.** The two Apple files are for later. Skip them for now, and have them checked again before an Apple launch: they still show the old website address and describe Hubballi only.

| File                                           | What it's for                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `play-store-listing.md`                        | Google: listing text and pictures                                                        |
| `images/`                                      | The finished Play icon and feature graphic, and the files they are made from             |
| `play-app-content.md`                          | Google: Data safety form and the other declarations                                      |
| `privacy-policy-fixes.md`                      | Your Privacy and Terms pages: what is still to change, for your client or lawyer to read |
| `app-store-connect.md`, `apple-app-privacy.md` | Apple, later                                                                             |

## Before you can submit

Each one of these can stop or reject the app.

- [ ] **Company Play account.** It takes the longest, so start first. See "Setting up the company Play account" below.
- [ ] **Terms that ban abusive content.** Google removes any app that does not forbid content that exploits children, and wants terms that forbid other abusive content too. On 23 December 2026 our published terms say neither. If the report-and-block update adds a general line about abusive content, the line about children is still needed. See `privacy-policy-fixes.md`, item 10.
- [ ] **Privacy page.** It still leaves out photos, videos, enquiries, reports and the IP address, and says deletion takes up to 90 days when it is immediate. Get the open points in `privacy-policy-fixes.md` approved and published.
- [ ] **What stays after an account is deleted.** Photos and video are now deleted with the account. The text of old listings is still kept with no end date, and Google wants the reason and period published. See `privacy-policy-fixes.md`, item 6.
- [ ] **Report and block.** Google wants this wherever people can post. Property pages and business pages have "Report or block". An update that adds it to buyer requirements, the answers to them and leads goes out before you submit. It also adds "Fake or fraud" and "Abusive or spam" to the reasons for reporting a property. Ask the developer to confirm that the build you upload and the live server both have it. Material seller pages have no report button; sellers are checked by our team before they can sell.
- [ ] **Reviewer sign-in.** Google's reviewers can't get your SMS. The server supports a reviewer number with a fixed code, for signing in and for Delete account. The developer still has to set `REVIEW_LOGIN_PHONE` and `REVIEW_LOGIN_CODE` on the live API, then you try both on the build you upload.
- [ ] **SMS for real users.** Website codes arrive. The app sends its code a different way, so sign in once on the release build with an ordinary number.
- [ ] **Something to look at.** A reviewer who opens empty sections may reject the app as unfinished. Properties, Materials (with pincode 580020) and Services must each show real content. Don't add made-up listings.
- [ ] **The right build.** Ask the developer to confirm, for the exact file you upload: made from the latest code, version 1.0.0, targets Android 16 (API level 36) or higher, is an Android App Bundle (.aab), supports 16 KB memory pages, uses the live server and website addresses, and has ordering switched off.
- [ ] **Package name.** After creating the app, check on the Play Console home page that `in.buynbuild.app` is registered to the company. It can never be changed or reused.

## Setting up the company Play account

Have these ready before you register. You cannot submit the app until Google has verified the account.

- [ ] The company's D-U-N-S number. You said it has one: check that it is in the name BUY N BUILD INTERNET PRIVATE LIMITED, with the same address as the next line.
- [ ] The company's legal name and address, written exactly the same in the Google payments profile and at Dun & Bradstreet. If they differ, Google can restrict the account.
- [ ] An official company document, and a government ID.
- [ ] The website https://www.buynbuild.in, verified in Google Search Console. Do this early: Google checks your identity and website before it lets you verify phone numbers.
- [ ] The company's official phone number, used by Google for checking and not shown to users.
- [ ] A developer phone number that someone answers. Google sends it a code and **shows it publicly**.
- [ ] A developer email on the company's own domain. Google says it should not be a generic or personal address. Google sends it a code and **shows it publicly**.
- [ ] A contact name, email and phone for Google to reach you. These are not shown to users.
- [ ] A way to pay Google's one-time registration fee.
- [ ] OWNER: trader or non-trader. Every active account must declare this under European and UK law by 1 February 2027, even if the app is only offered in India. Google says an account that doesn't distribute apps there can declare as a non-trader. Your answer must be true, so check it with your lawyer. It is under **Manage account > Account details > About you**. If you ever add a European country or the UK, look at it again first.

Google Play will show the public the company's legal name, address, D-U-N-S number, developer email and developer phone.

## The order to do things

1. Open the company Play account.
2. Test that `support@buynbuild.in` receives mail.
3. Send `privacy-policy-fixes.md` to your client or lawyer. Have the developer publish the approved text.
4. Get the reviewer sign-in and the build from the developer. Try both on a real phone.
5. Take the screenshots from that build. The Play icon and feature graphic are ready in `images/`: look at them and approve them.
6. Fill in `play-store-listing.md`, then `play-app-content.md`. Upload to internal testing first.
7. Read the listing once more, then submit.

## The blanks only you can fill

Everything marked `OWNER:` in the Google files is here.

| What                                                                                                                 | Where it goes                                                               |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| OWNER: the reviewer phone number (from the developer)                                                                | Sign-in details                                                             |
| OWNER: the reviewer code (from the developer)                                                                        | Sign-in details. Type it into the console only. Never into a file or a chat |
| OWNER: confirmation that support@buynbuild.in receives mail                                                          | The listing and the Privacy page show this address                          |
| OWNER: D-U-N-S number, company document, ID of the person registering, and a phone number that can be shown publicly | The company Play account                                                    |
| OWNER: whether to tick Restrict Minor Access                                                                         | Target audience                                                             |
| OWNER: phone screenshots, from the release build with real listings                                                  | The listing. Sizes and order are in `play-store-listing.md`                 |
| OWNER: approval of the Play icon and feature graphic in `images/`                                                    | The listing                                                                 |
| OWNER: trader or non-trader (ask your lawyer)                                                                        | The company Play account                                                    |

## Three things to remember

- Always write website links with the `www`: `https://www.buynbuild.in`. Without it, inner links such as the privacy page don't open.
- Don't add "verified", numbers of listings or sellers, delivery, or "best" and "No. 1" to any listing text or picture.
- Lines marked **Check when you fill this in** could not be confirmed on an official Google page. Read what the console says and go with that.

## After launch

- [ ] By 15 February 2027: ask the developer to check the app's memory use in Play Console (Android vitals) and its code size (DEX) in the app bundle explorer. If the code is over 10 MB, at least 25% of it must be optimised. Apps that fail may be shown less, or have updates or new installs limited.
