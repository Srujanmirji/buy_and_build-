# Privacy and Terms pages: what to fix before you submit

> **This is a draft. Your client or a lawyer must read it before any of it goes live.**
> It was written by comparing the two pages with what the app's code does. It is not legal advice.
> **Updated 25 December 2026**, against the pages as they are in the code; the live pages were not re-read. The website now has the company name, registered address, grievance officer and DigiLocker wording. Item 7 is finished, and items 3, 4 and 8 are partly done. The rest is still to do.

Google and Apple compare your privacy policy with the app and with your privacy form answers. Today they don't match. The text on the site lives in `apps/web/src/features/legal/legal-content.ts`; a developer makes the change once the words are approved.

Do them in this order. 1 to 7 are the Privacy page, 8 to 10 are the Terms page.

## Privacy page

### 1. Section 1, "Data We Collect"

**Now:** talks about orders, delivery schedules, invoices and payment confirmations.
**Problem:** nothing can be ordered or paid for in the app. It also leaves out photos, videos, enquiries, reports, notifications and the IP address kept at sign-in.
**Proposed:**

```text
We collect only the data needed to run the marketplace. What we hold depends on what you do:

- Account: your mobile number, which we check with a one-time code, and an account ID. If you add them: your name, email address, address, city, pincode and GSTIN.
- Listings you post: the details, description, locality and price of a property or business, any second contact number you give, and the photos, floor plans and video you attach. We remove embedded photo data such as GPS location from photos when you upload them.
- Property papers: if you choose to send them, a photo or scan of a document that shows you own the property or may list it, such as a sale deed, khata certificate, tax receipt or authorisation letter, and its file name. Only you and our review team can open these.
- What you are looking for: if you post a requirement, the kind of property, city, areas, budget, size and note you enter. Approved agents and builders, owners with a live listing our team has checked, and our own team can see it. Agents, builders and owners see your phone number only after they answer, and only if you chose to share it. If you answer someone's requirement, that person sees your message and your business name, or your first name and last initial.
- Contacting people: which owners' or businesses' numbers you asked for, the messages you send to owners and builders, and the enquiries you send to material sellers, including your pincode, quantity and note.
- Contacting us: the name, email address, message and any phone number you give when you write to our team.
- Things you save or tell us: saved homes, saved searches, reports you send us, people you block, and notes you keep on your own leads.
- Security: the IP address and a description of the device or browser used for each sign-in.
- Error reports: if a screen breaks, or the app cannot read something, it sends us the error message, technical details, the screen name, the app version and a short description of the app or phone software. We do not attach your name, number or account.
- Notifications: if you turn on app notifications, a token that lets us send alerts to your phone. On Android, Google's Firebase service also creates an installation ID for the app when it first opens, whether or not you turn notifications on.

The app does not read your phone's location, contacts or microphone. It uses the camera only when you choose to take a photo. It has no advertising or analytics tracking.

If you place an order for materials on our website when ordering is available, we also keep the order, delivery address, invoice and payment confirmation.
```

Keep the "Identity and verification data" point that is on the live page now. It covers people who apply on the website to be verified, and service businesses that ask to be verified in the app.

Developer to confirm before publishing: that photo data is also removed from videos. If it isn't, keep the sentence to photos, as written.

### 2. Section 2, "How We Handle Aadhaar, PAN, and KYC Documents"

**Now:** reads as if everyone's identity documents are collected.
**Problem:** the app never asks for Aadhaar, and from version code 4 it asks for a PAN only when a service business chooses to be verified. Some website flows for sellers, agents and service businesses ask for more. A reviewer reading this page will expect to see it in your privacy form.
**Proposed:** keep the section, and add this as its first paragraph.

```text
This section applies only if you ask to be verified: on our website as a seller, an agent, a service business or a property owner, or in the Buy N Build mobile app as a service business. In the app, a service business sends its PAN number and a picture of the PAN card, and its GSTIN or trade licence. The app never asks for your Aadhaar number, and you do not need any of these to browse, contact people or post.
```

### 3. Sections 3 and 4: enquiries, and "verify before listings go live"

**Now:** section 3 covers asking for a phone number but not materials enquiries. Section 4 now describes verification correctly, but still says we process orders and arrange delivery.
**Problem:** enquiries also pass your name and number to another person, and nothing can be ordered at launch.

Add to the end of section 3:

```text
When you write to a property's owner or a project's builder, they receive your name, your mobile number and your message. When you send an enquiry about building materials, each seller you choose receives your name, your mobile number, your pincode, the product, and any quantity and note you entered, so that they can call you back. If you post a requirement and choose to share your number, the agents, builders and owners who answer it can see your number. If you answer someone's requirement, they see your name and message.
```

Section 4 already has corrected wording about verification. Keep that line, and replace the rest of the list:

```text
- To create and secure your account, and to sign you in with a one-time code.
- To show listings, materials and businesses for your city, pincode and search.
- To publish the listings you post.
- To pass your name and number to an owner, business or seller when you ask for their number or send them an enquiry.
- To send you notifications about your account, listings and enquiries, if you turn them on.
- To review listings and reports, and to detect fraud, abuse and misleading listings. Some listings are checked before they appear and some after.
- (keep the live line about verification here)
- To meet applicable legal, tax and regulatory obligations.
```

### 4. Section 5, "Who We Share Data With"

**Now:** names MSG91, Cashfree, Google Maps and Cloudflare.
**Problem:** Railway, which hosts the servers and database, is missing. So is the fact that what you publish is public.
**Proposed:** use this for the point about companies that work for us, and add the second point.

```text
- With companies that run parts of the service for us: MSG91 (sends sign-in codes by SMS), Cloudflare (stores photos, videos and files), Railway (hosts our servers and database), Expo, Google and Apple (deliver alerts to phones that allow them), Google Maps (location search on the website) and Cashfree (payments on the website, when payments are available). They may use the data only to provide that service to us. Some of them may process data outside India.
- With everyone who uses Buy N Build, for what you choose to publish: your listing or business page, including its photos, video and locality. Your phone number is not part of the public page unless you choose to publish it.
```

Expo, Google and Apple are in the list because the apps send alerts from Android version code 8 and iPhone build 9. Client or lawyer to confirm that the list is complete and that your terms with these companies support the wording. Apple also wants a sentence saying they protect the data to the same or an equal standard.

### 5. Section 6, "Your Rights"

**Now:** tells people to write "from your registered email address".
**Problem:** email is optional. Many users will not have one on their account. The Delete account page already accepts the registered number instead.
**Proposed:** replace that sentence.

```text
To exercise any of these rights, write to support@buynbuild.in from the email on your account, or tell us your registered mobile number so we can check the account is yours. You can also delete your account yourself, in the app under Account or on our website.
```

### 6. Section 7, "How Long We Keep Data"

**Now:** says personal data is deleted or anonymised "within 90 days" of closing the account.
**Problem:** the app and the Delete account page say deletion happens straight away. The two pages contradict each other. It also doesn't say that the text of taken-down listings stays on record. Google asks for retention to be stated.
**Proposed:**

```text
We keep your account data for as long as your account is open. Sign-in records, including IP address and device description, are deleted shortly after that sign-in ends or expires.

When you delete your account, deletion happens straight away. We erase your name, phone number, email, address and GSTIN from your account, and delete your saved homes, saved searches, notifications, push tokens, sign-in records, blocks, the reports you filed and the enquiries you sent. We also delete the photos, floor plans, videos and voice recordings on your listings, projects and business pages, and any property papers you sent us. Your name and number are removed from other people's leads.

Some things are kept:

- Property listings, projects and business pages you posted are taken down and no longer shown to anyone. Their text is kept on our records, without the photos and video, because other people's history refers to them. Write to support@buynbuild.in if you want us to remove this as well.
- If you ever placed an order, the order and invoice records are kept for eight years for Indian tax and accounting law, without your name and phone number.
- Records of payouts made to agents are kept for the same reason.
- Other records are kept longer only where a law requires it, and are used only to answer a legal or regulatory query.
```

**Google's rule:** deleting an account must also delete the data tied to it. You may keep only what you need for reasons such as security, fraud prevention or law, and you must tell users clearly. Photos and video are now deleted with the account (pull request 409), and the Delete account page and the app's Delete account screen both say so. The Privacy page must say the same.

Client or lawyer to decide: how long the text of taken-down listings is kept. Today the code keeps it with no end date. If you name a period, the developer has to build the clean-up first.

Developer to check before launch: whether any real person deleted their account before this change went live. Their photos and video are still in storage and need a one-time clean-up.

### 7. Section 11, "Grievance Officer": done

The name and registered address were published on 23 December 2026. Nothing to do, except to confirm that mail to support@buynbuild.in arrives.

## Terms page

### 8. Section 1: what we say we verify

**Now:** section 5 is already corrected, so leave it. Section 1 still says "We verify identity and moderate listings". Replace only the second paragraph of section 1:

```text
Contracts for a property, materials or a service are formed directly between you and the other person. We moderate listings. We check material sellers and agents, and other people can choose to be verified. Being listed on Buy N Build does not mean we have verified someone, and verification where it exists is a reasonable-effort check. It is not a guarantee of quality, title, workmanship or the outcome of any transaction.
```

### 9. Sections 6 and 7: orders and delivery

**Now:** describe delivery charges, confirming an order, payment for material orders and inspecting deliveries.
**Problem:** none of that is available at launch.
**Proposed:** add this as the first paragraph of section 6, and put "This section applies only when ordering materials is available on Buy N Build." at the top of section 7.

```text
At launch, Buy N Build does not take orders or payments for building materials. Material prices shown are estimates. You send an enquiry, and the price, supply and any delivery are agreed directly between you and the seller.
```

### 10. Section 4, "Prohibited Conduct": children, reporting and blocking

**Now:** section 4 bans content that is abusive, threatening, hateful, sexually explicit, fraudulent or spam. It says nothing about children, or about reporting and blocking.
**Problem:** Google Play's Child Endangerment policy removes any app that does not forbid content that exploits or abuses children. Its User Generated Content policy and Apple's guideline 1.2 expect users to be told what is not allowed and what happens to it.
**Proposed:** add to the list in section 4, then add the paragraph after it.

```text
- Post, upload or send anything that is illegal, obscene or violent.
- Post, upload, share or ask for any content that sexually exploits, abuses or endangers a child. We remove it, close the account and report it to the authorities.
- Harass, threaten or abuse any person you find or contact through Buy N Build.
```

```text
We do not allow objectionable content or abusive users. In the app you can report a property listing, a business page, a buyer requirement, an answer to one or a lead, and block the person behind it. You can report anything else to support@buynbuild.in. We review reports, remove content that breaks these terms, and suspend or close the accounts responsible.
```

Client or lawyer to confirm the promises to report to the authorities and to act on reports, and how fast.

## Last step

Change "last updated" on both pages to the day the new text goes live.
