# Play Console: App content and Data safety

Play Console, then **Monitor and improve > Policy and programs > App content**. Do each card below.

**Status on 31 December 2026:** every card is done, Data safety is saved, and the target audience is 18+. Use this page to check the answers, and to change them when the app changes.

These answers describe version 1.0.0 (version code 12) as the code is on 31 December 2026, with push notifications switched on and materials ordering and Premium switched off. They also count on the build and the live server having report and block for buyer requirements, their answers and leads, and the blocked-word filter, all of which are in the code. If ordering or Premium is turned on, or payments, ads, analytics or crash reporting are added, come back and change them **before** that version goes out.

## 1. Privacy policy

```text
https://www.buynbuild.in/privacy
```

The company name, address and grievance officer are published. The rest of the policy still has to match this form: see `privacy-policy-fixes.md` before you send the app for review.

## 2. Ads

**No, my app does not contain ads.**

## 3. Sign-in details (older screens say App access)

**All or some functionality is restricted.** Browsing is open. Contacting owners, enquiring, saving and posting need a sign-in.

The fixed-code sign-in is set up on the live server and tested on both apps. It works for signing in and for Delete account. The number and code are saved in Play Console.

- The number and code must keep working for every future update too, and from any country. If the code stops working, Google can reject the app.
- Test sparingly. From one network, the number can ask for a code 3 times an hour and 6 times a day, and 5 wrong codes lock it for an hour.
- Never give this account a staff role, or the fixed code stops working.

| Field                   | Answer                                                              |
| ----------------------- | ------------------------------------------------------------------- |
| Name of the instruction | Reviewer sign-in                                                    |
| Username / phone number | Saved in Play Console. Never write it here                          |
| Password                | Saved in Play Console only. Never save it in this folder or in chat |

Any other instructions (1347 characters; check the limit the box shows):

```text
Browsing needs no account. The app opens on Properties. To open Materials or Services, tap their names at the top. For Materials, enter pincode 580020.
To sign in: open the You tab, tap Sign in, enter the 10-digit reviewer number and tap Send code. No SMS is sent to this number. Enter the fixed 6-digit code given here. It works each time. If "About you" appears, tap Skip.
To report or block: open a property or a business page in Services, scroll down and tap Report or block. Buyer requirements, answers to them and leads have the same controls, but this account sees those only once it has a live listing, an answer or a lead. Blocked people are listed in the You tab.
To delete the account: You tab, Delete account, tap the button that texts a code, then enter the same fixed code. Deletion is immediate. Signing in again with the same number starts a new, empty account.
To post: Sell tab in Properties. An owner's listing or a business page goes live straight away, so please do not publish test listings.
Phone numbers are locked until a signed-in user asks for one. The person whose number you ask for can see the reviewer number. Each account has a limited number of free requests a month.
Text that others read is refused by our server if it holds a listed abusive word.
The app takes no orders or payments and has no in-app purchases.
```

## 4. Content rating

Start the questionnaire. Email: `support@buynbuild.in`. Category: **All other app types** (it is not a game or a social app).

| Question about                                                                                      | Answer                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Violence, fear, sexuality, language, drugs, alcohol, tobacco                                        | No                                                                                                                                                                                                                               |
| Gambling                                                                                            | No                                                                                                                                                                                                                               |
| Can users interact or exchange content with other users?                                            | **Yes.** Listings, business pages and photos are public. Enquiries go to sellers. Buyers can post what they are looking for, and approved agents and builders, and owners with a checked live listing, can answer with a message |
| If asked: does the app share users' personal information, such as a phone number, with other users? | **Yes**, when a user asks for a number, sends an enquiry, or chooses to share their number on a requirement                                                                                                                      |
| Does the app share the user's current physical location with other users?                           | No                                                                                                                                                                                                                               |
| Can users buy digital goods?                                                                        | No                                                                                                                                                                                                                               |
| Is the app a web browser or search engine?                                                          | No                                                                                                                                                                                                                               |
| Can users report content or block other users?                                                      | **Yes.** "Report or block" is on property pages, business pages in Services, buyer requirements and the answers to them. A lead has "Report" and "Block this buyer". A material shop's page has "Report this shop"               |

Check when you fill this in: the questions are generated by IARC and change. Answer by meaning.

## 5. Target audience and content

- Target age group: **18 and over** only. The terms and the privacy policy both say 18+.
- Could the store listing unintentionally appeal to children? **No.**
- **Restrict Minor Access** (a tick box on the same screen): optional. It stops people Google believes are under 18 from finding or downloading the app. It fits our 18+ terms, but may also hide the app from adults Google has misjudged. OWNER: decide.

## 6. Data safety

### Overview questions

| Question                                                                | Answer                                                                                        |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Does your app collect or share any of the required user data types?     | Yes                                                                                           |
| Is all of the user data encrypted in transit?                           | Yes                                                                                           |
| How can users create an account?                                        | Phone number with a one-time code (choose "Other" and write this if there is no exact option) |
| Delete account URL                                                      | `https://www.buynbuild.in/delete-account`                                                     |
| Can users ask for some data to be deleted without deleting the account? | Yes, by writing to support@buynbuild.in (Privacy policy, section 6)                           |

### Data types

For every row: **Collected: Yes. Processed ephemerally: No.** Also tick **Device or other IDs**, **Crash logs** and **Diagnostics**, as the notes below the table say. Leave every other data type unticked.

| Data type                                      | Shared?                                                                                                                                                                                                                                   | Required or optional                 | Purposes                                                                         | What it is, and where in the code                                                                                                                                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personal info: **Name**                        | **Yes**, with the owner or business whose number the user asks for, the owner, builder or sellers the user writes to, and a buyer whose requirement the user answers                                                                      | Optional                             | App functionality, Account management                                            | First name and last initial also show on a listing the user posts. `reveals/ContactPanel.tsx`, `reveals.repository.ts`, `material-enquiries.service.ts`, `listings.repository.ts`                                                               |
| Personal info: **Phone number**                | **Yes**, same people. An owner's or business's number, and any second number on a listing, is given to a signed-in user who asks for it. A buyer's number goes to people who answer their requirement only if the buyer chose to share it | Optional (browsing needs no account) | App functionality, Account management, Fraud prevention, security and compliance | `auth/auth.client.ts`, `reveals.repository.ts`, `material-enquiries.service.ts`, `requirements.service.ts`                                                                                                                                      |
| Personal info: **Email address**               | No                                                                                                                                                                                                                                        | Optional                             | App functionality, Account management                                            | Also asked for on a message to our team, so we can reply. `(account)/account.tsx`, `onboarding.tsx`, `support/AskTeamForm.tsx`                                                                                                                  |
| Personal info: **User IDs**                    | No                                                                                                                                                                                                                                        | Optional (browsing needs no account) | App functionality, Account management, Fraud prevention, security and compliance | `identity.schema.ts` (`users`, `sessions`)                                                                                                                                                                                                      |
| Personal info: **Address**                     | **Yes**: only the pincode, which goes to sellers with an enquiry                                                                                                                                                                          | Optional                             | App functionality, Account management                                            | House and street, city and pincode. `onboarding.tsx`, `(account)/account.tsx`, `material-enquiries.service.ts`                                                                                                                                  |
| Personal info: **Other info**                  | No                                                                                                                                                                                                                                        | Optional                             | App functionality                                                                | GSTIN, which has the holder's PAN inside it. A service business that asks to be verified also sends its PAN number, and a trade licence or Council of Architecture number if it has one. `(account)/account.tsx`, `trades/CheckCard.tsx`        |
| Location: **Approximate location**             | **Yes**: the pincode, as above                                                                                                                                                                                                            | Optional                             | App functionality, Account management                                            | The city and pincode the user types. See the note on location below                                                                                                                                                                             |
| Messages: **Other in-app messages**            | **Yes**, with the owner, builder or sellers the user writes to, and with a buyer whose requirement the user answers. Messages to our team are not shared                                                                                  | Optional                             | App functionality                                                                | `marketplace/enquiry.ts`, `requirements/RespondSheet.tsx`, `reveals/reveals.client.ts`, `support/support.client.ts`                                                                                                                             |
| Photos and videos: **Photos**                  | No (the user publishes them on their own listing or business page; pictures of property papers and of a business's PAN card, GST certificate or licence stay private to our review team)                                                  | Optional                             | App functionality, Fraud prevention, security and compliance                     | Chosen from the phone or taken with the camera. `ui/PhotoSourceSheet.tsx`, `post/steps/photos/PhotoGrid.tsx`, `post/steps/review/ProofRow.tsx`, `trades/CheckCard.tsx`                                                                          |
| Photos and videos: **Videos**                  | No (the user publishes them on their own listing)                                                                                                                                                                                         | Optional                             | App functionality                                                                | `post/steps/photos/VideoPicker.tsx`                                                                                                                                                                                                             |
| Files and docs: **Files and docs**             | No (only the person who posts and our review team can open them)                                                                                                                                                                          | Optional                             | App functionality, Fraud prevention, security and compliance                     | Proof of ownership or authorisation letter, added when posting a property. `post/steps/review/ProofRow.tsx`, `estate.schema.ts` (`listing_documents`)                                                                                           |
| App activity: **App interactions**             | **Yes**: an owner or business sees who asked for their number, for which listing, and when. Saved homes and blocks are not shared                                                                                                         | Optional                             | App functionality, Fraud prevention, security and compliance                     | `reveals/reveals.client.ts`, `reveals/blocks.client.ts`, `estate/useShortlist.ts`                                                                                                                                                               |
| App activity: **In-app search history**        | No                                                                                                                                                                                                                                        | Optional                             | App functionality                                                                | Only searches the user chooses to save. `estate/savedSearches.client.ts`                                                                                                                                                                        |
| App activity: **Other user-generated content** | No (the user publishes it, keeps it as a private note, or sends it to our team)                                                                                                                                                           | Optional                             | App functionality, Fraud prevention, security and compliance                     | Listing text (including a RERA number), business pages, buyer requirements, notes on leads, reports. `estate/estate.client.ts`, `sell/service.tsx`, `requirements/requirements.client.ts`, `reveals/LeadSheet.tsx`, `reveals/ReportOrBlock.tsx` |

Notes, so you know why:

- **Optional badges** (independent security review, UPI payments): skip them. We have not had that review, and the app takes no payments.
- **"Shared".** Google lets you leave out sharing that the user starts themselves and expects. We answer Yes for those rows anyway, because it is the safer answer.
- **"Optional".** Google counts data as optional when the app can be used without signing in and the data is asked for only at sign-in. That is this app.
- **MSG91, Cloudflare, Railway, Expo and Firebase** work for us (SMS, photo and file storage, servers, and push alerts for the last two). Google does not count service providers as "shared".
- **Device or other IDs: leave unticked up to version code 7, tick from version code 8.** Collected: Yes. Shared: No. **Required**. App functionality. From version code 8 push alerts are on, and Firebase makes an installation ID when the app first opens, before anyone signs in, so it is not optional. Phones that allow alerts also send a push token to our server and Expo.
- **Location.** The app never reads the phone's location and has no location permission. But Google's definition of approximate location includes "the city a user is in" and does not say whether a typed city counts, so we take the cautious answer and tick Approximate location. Leave Precise location unticked.
- **IP address and app description.** The server keeps the IP address and a short description of the app or phone software with each sign-in, for security, and deletes them about a day after that sign-in ends or expires. It also uses the IP address to limit repeated requests. It does not use it to work out where the user is.
- **PAN, from version code 4.** A service business that asks to be verified sends its PAN number and a picture of the card in the app. Property owners, buyers and shops are not asked for it there. We found no box of its own for a government ID, so it goes under **Other info** (the number) and **Photos** (the picture). Check this against the form when you fill it in.
- **Aadhaar, bank and payment details: not asked for in the app.** Checks that need them happen on the website. Leave **Financial info** unticked.
- **Camera.** The app asks for it only when someone taps Take a photo. It has no box of its own: the pictures come under **Photos**.
- **Support messages** can be written in the app from version code 4: name, email, an optional phone number and the message. They are covered by the Name, Email address, Phone number and Other in-app messages rows.
- **Crash logs and Diagnostics: tick both.** Shared: No. Processed ephemerally: No. Required. Purpose: Analytics (Google's wording for it covers diagnosing and fixing crashes). When something in the app breaks, or it cannot read an item in a list, it sends our own server the error message, technical trace, screen and app version, with long numbers removed and without the account. `apps/mobile/src/lib/reportError.ts`, `errorReport.ts`. There is no crash or analytics SDK from another company.

## 7. Advertising ID

**No**, the app does not use an advertising ID.

## 8. The other cards

| Card                                               | Answer                                                                                                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Government apps                                    | No                                                                                                                                                                                                            |
| Financial features                                 | My app doesn't provide any financial features. Google requires this card from every app                                                                                                                       |
| Health apps                                        | My app doesn't provide any health features. Google requires this card from every app                                                                                                                          |
| News app                                           | No                                                                                                                                                                                                            |
| Trader status                                      | Answered. You only see this card if the company account is declared a trader. See `README.md`, "The company Play account"                                                                                     |
| Social or dating features / Child safety standards | Not applicable: this is for Social and Dating apps and for anonymous or random chat apps. Our Terms must still forbid any content that exploits or endangers children. See `privacy-policy-fixes.md`, item 10 |

## 9. Testing before production

The 12-tester, 14-day rule is only for personal accounts created after 13 November 2023. Your account is an organisation account, so it does not apply. Internal testing is optional, and it is done: version code 12 is with testers and works.

## Google pages these answers were checked against

23 December 2026: [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [app review and sign-in details](https://support.google.com/googleplay/android-developer/answer/9859455), [sign-in details that work](https://support.google.com/googleplay/android-developer/answer/15748846), [content ratings](https://support.google.com/googleplay/android-developer/answer/9859655), [target audience](https://support.google.com/googleplay/android-developer/answer/9867159), [user generated content](https://support.google.com/googleplay/android-developer/answer/9876937), [child safety standards](https://support.google.com/googleplay/android-developer/answer/14747720), [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [trader status](https://support.google.com/googleplay/android-developer/answer/17594752), [testing rules](https://support.google.com/googleplay/android-developer/answer/14151465).
