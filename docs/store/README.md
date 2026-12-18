# Putting Buy N Build on the App Store and Google Play

Start here. The other files in this folder are what you copy and paste.

| File | What it's for |
|---|---|
| `app-store-connect.md` | Apple: all the listing text, links, age rating, notes for the reviewer |
| `apple-app-privacy.md` | Apple: the privacy questions, with the answers |
| `play-store-listing.md` | Google: listing text, and the pictures to make |
| `play-app-content.md` | Google: Data safety form and the other declarations |
| `privacy-policy-fixes.md` | Your Privacy and Terms pages: what to change, for your client or lawyer to read |

## Before you can submit

These are not paperwork. Each one can stop or reject the app.

- [ ] **Reviewer sign-in.** Sign-in is by SMS code only, and Apple and Google's reviewers can't get your SMS. Ask the developer for a reviewer phone number with a fixed code. The code must work for signing in and for Delete account. The server supports this now; the remaining step is setting REVIEW_LOGIN_PHONE and REVIEW_LOGIN_CODE on the live API. Both stores need it.
- [ ] **SMS for real users.** Sending the code needs a DLT-approved MSG91 template, which did not exist when this was written. Check with the developer that a normal person can sign in on the live app.
- [ ] **Privacy and Terms pages.** Get the wording in `privacy-policy-fixes.md` read, then published. The live Privacy page still shows "to be completed before launch" for the grievance officer and address.
- [ ] **Report and block.** Property listings and business pages in Services both have "Report or block" in the app. Apple's guideline 1.2 asks for a way to report content and to block abusive users, so check both screens once on the build you upload.
- [ ] **The release settings change (pull request 332).** It was still open when this was written. Ask the developer to merge it before making the build you upload.
- [ ] **Something to look at.** A reviewer who opens empty sections may reject the app as unfinished. Make sure Properties, Materials (with pincode 580020) and Services each show real content on the live app. Don't add made-up listings.
- [ ] **12 testers for 14 days.** Only if your Play account is a personal one created after 13 November 2023. It takes two weeks, so find out early.

## The order to do things

1. Find out what kind of Play account you have (see the last item above).
2. Test that `support@buynbuild.in` receives mail.
3. Fill in the blanks in the list below.
4. Send `privacy-policy-fixes.md` to your client or lawyer. Have the developer publish the approved text.
5. Get the reviewer sign-in from the developer and try it yourself.
6. Get the build from the developer. Take the screenshots from that build. Make the Play icon and feature graphic.
7. **Google:** fill in `play-store-listing.md`, then `play-app-content.md`. Upload to internal or closed testing first.
8. **Apple:** fill in `app-store-connect.md`, then `apple-app-privacy.md`. Try the build in TestFlight first.
9. Read both listings once more, then submit.

## The blanks only you can fill

Everything marked `OWNER:` in this folder is here.

| What | Where it goes |
|---|---|
| OWNER: the reviewer phone number (from the developer) | Apple sign-in information and review notes; Play App access |
| OWNER: the reviewer code (from the developer) | Apple Password field; Play App access. Type it into the consoles only. Never into a file or a chat |
| OWNER: name, phone and email of the person Apple can contact | Apple, App Review information |
| OWNER: copyright holder's legal name | Apple, Copyright |
| OWNER: version number for the first release (ask the developer) | Apple, version |
| OWNER: confirmation that support@buynbuild.in receives mail | Both stores show this address |
| OWNER: confirmation that grievance@buynbuild.in receives mail | Privacy page |
| OWNER: grievance officer's name | Privacy page |
| OWNER: registered address | Privacy page |
| OWNER: whether the Play account is personal or organisation, and when it was created | Decides the 12-tester rule |
| OWNER: developer account details, including the D-U-N-S number for an organisation account | Asked when you register with Apple or Google as a company |
| OWNER: screenshots, Play icon and Play feature graphic | Both listings. Sizes are in the two listing files |

## Three things to remember

- All website links in these files use the temporary Railway address, because `buynbuild.app` doesn't work yet. When the domain changes, update the links in both consoles.
- Don't add "verified", numbers of listings or sellers, delivery, or "best" and "No. 1" to any listing text or picture.
- Lines marked **Check when you fill this in** could not be confirmed on an official Apple or Google page. Read what the console says and go with that.
