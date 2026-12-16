# Privacy and Terms pages: what to fix before you submit

> **This is a draft. Your client or a lawyer must read it before any of it goes live.**
> It was written by comparing the two pages with what the app's code does. It is not legal advice.
> Nothing on the website has been changed.

Apple and Google both compare your privacy policy with the app and with your privacy form answers. Today they don't match. The text on the site lives in `apps/web/src/features/legal/legal-content.ts`; a developer makes the change once the words are approved.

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
- Contacting people: which owners' or businesses' numbers you asked for, and the enquiries you send to material sellers, including your pincode, quantity and note.
- Things you save or tell us: saved homes, saved searches, reports you send us, people you block, and notes you keep on your own leads.
- Security: the IP address and a description of the device or browser used for each sign-in.
- Notifications: if you turn them on, a token that lets us send alerts to your phone.

The app does not read your phone's location, contacts, camera or microphone. It has no advertising or analytics tracking.

If you place an order for materials on our website when ordering is available, we also keep the order, delivery address, invoice and payment confirmation.
```

Developer to confirm before publishing: that photo data is also removed from videos. If it isn't, keep the sentence to photos, as written.

### 2. Section 2, "How We Handle Aadhaar, PAN, and KYC Documents"

**Now:** reads as if everyone's identity documents are collected.
**Problem:** the app never asks for Aadhaar or PAN. Some website flows for sellers, agents and service businesses do. A reviewer reading this page will expect to see it in your privacy form.
**Proposed:** keep the section, and add this as its first paragraph.

```text
This section applies only if you apply on our website to be verified as a seller, an agent or a service business. The Buy N Build mobile app does not ask for your Aadhaar number, PAN or identity documents, and you do not need them to browse, contact people or post from the app.
```

### 3. Sections 3 and 4: enquiries, and "verify before listings go live"

**Now:** section 3 covers asking for a phone number but not materials enquiries. Section 4 says we verify sellers, service providers and agents "before their listings go live", and that we process orders and arrange delivery.
**Problem:** enquiries also pass your name and number to another person. And the app does not verify first: an owner's property listing and a new business page appear straight away (`apps/api/src/modules/estate/listings/listings.service.ts:571`, `apps/mobile/src/app/sell/service.tsx:205`).

Add to the end of section 3:

```text
When you send an enquiry about building materials, each seller you choose receives your name, your mobile number, your pincode, the product, and any quantity and note you entered, so that they can call you back.
```

Replace the list in section 4:

```text
- To create and secure your account, and to sign you in with a one-time code.
- To show listings, materials and businesses for your city, pincode and search.
- To publish the listings you post.
- To pass your name and number to an owner, business or seller when you ask for their number or send them an enquiry.
- To send you notifications about your account, listings and enquiries, if you turn them on.
- To review listings and reports, and to detect fraud, abuse and misleading listings. Some listings are checked before they appear and some after.
- To verify sellers, agents and service businesses who apply for verification.
- To meet applicable legal, tax and regulatory obligations.
```

### 4. Section 5, "Who We Share Data With"

**Now:** names payment processors and logistics partners, and nobody else by name.
**Problem:** the companies the app really uses are missing. Apple guideline 5.1.1(i) also wants a statement that third parties give the same or equal protection to user data.
**Proposed:**

```text
We do not sell personal data. We share it only in these situations:

- With the owner, agent or business whose number you asked for, or the sellers you sent an enquiry to.
- With everyone who uses Buy N Build, for what you choose to publish: your listing or business page, including its photos, video and locality. Your phone number is not part of the public page unless you choose to publish it.
- With companies that run parts of the service for us: MSG91 (sends sign-in codes by SMS), Expo together with Apple and Google (deliver push notifications), Cloudflare (stores photos, videos and files) and Railway (hosts our servers and database). They may use the data only to provide that service to us, and we require them to protect it to the same or an equal standard as this policy.
- If you pay or order on our website: with the payment processor and, for a delivery, the delivery partner. Payout bank details of agents are handled as described in this policy.
- With professional advisers and auditors bound by confidentiality.
- With law enforcement or regulators where we are legally required to respond to a valid, lawful request.
```

Client or lawyer to confirm: that you do have terms with these companies that support the "same or an equal standard" sentence, and that the list of companies is complete. Developer to confirm: that photos on the live server are stored on Cloudflare R2.

Keep the existing wording about encrypted payout account numbers if agent payouts stay live on the website.

### 5. Section 6, "Your Rights"

**Now:** tells people to write "from your registered email address".
**Problem:** email is optional. Many users will not have one on their account. The Delete account page already accepts the registered number instead.
**Proposed:** replace that sentence.

```text
To exercise any of these rights, write to support@buynbuild.in from the email on your account, or tell us your registered mobile number so we can check the account is yours. You can also delete your account yourself, in the app under Account or on our website.
```

### 6. Section 7, "How Long We Keep Data"

**Now:** says personal data is deleted or anonymised "within 90 days" of closing the account.
**Problem:** the app and the Delete account page say deletion happens straight away. The two pages contradict each other. It also doesn't say that taken-down listings, with their photos and video, stay on record. Google asks for retention to be stated.
**Proposed:**

```text
We keep your account data for as long as your account is open. Sign-in records, including IP address and device description, are deleted shortly after that sign-in ends or expires.

When you delete your account, deletion happens straight away. We erase your name, phone number, email, address and GSTIN from your account, and delete your saved homes, saved searches, notifications, push tokens, sign-in records, blocks, the reports you filed and the enquiries you sent. Your name and number are removed from other people's leads.

Some things are kept:

- Property listings, projects and business pages you posted are taken down and no longer shown to anyone. A record of them, which can include their text, photos and video, is kept because other people's history refers to them. Write to support@buynbuild.in if you want us to remove these as well.
- If you ever placed an order, the order and invoice records are kept for eight years for Indian tax and accounting law, without your name and phone number.
- Records of payouts made to agents are kept for the same reason.
- Other records are kept longer only where a law requires it, and are used only to answer a legal or regulatory query.
```

Client or lawyer to decide: how long taken-down listings and their photos are kept. Today the code keeps them with no end date. If you name a period, the developer has to build the clean-up first. Also: photos from a draft listing that was never posted can stay in storage after deletion today, and the developer should fix that or the lawyer should cover it.

### 7. Section 11, "Grievance Officer"

**Now:** the name and address on the live page are placeholders: "[GRIEVANCE OFFICER NAME — to be completed before launch]" and "[REGISTERED ADDRESS — to be completed before launch]".
**Problem:** a reviewer will see an unfinished page, and Indian IT Rules require both.
**Proposed:**

```text
Name: OWNER: grievance officer's name
Email: grievance@buynbuild.in
Address: OWNER: registered address
Acknowledgement within 24 hours; resolution within 15 days.
```

OWNER: confirm that mail to grievance@buynbuild.in arrives. It needs to exist as a mailbox or an alias of support@.

## Terms page

### 8. Introduction, section 1 and section 5: what we say we verify

**Now:** "We verify identity and moderate listings", and section 5 says seller, agent and service-provider accounts "go through identity verification before listings are published".
**Problem:** that is not what the app does. A business page appears straight away without any identity check, and so does an owner's property listing.

Replace the second paragraph of section 1:

```text
Contracts for a property, materials or a service are formed directly between you and the other person. We moderate listings, and some people choose to be verified by us. Listing on Buy N Build does not mean we have verified someone, and verification where it exists is a reasonable-effort check. It is not a guarantee of quality, title, workmanship or the outcome of any transaction.
```

Replace the first paragraph of section 5:

```text
Some listings are checked by our team before they appear and some after they appear. Some features need you to apply for verification first. At any time we may request documents, pause a listing for review, require corrections, take a listing down or reject an application.
```

### 9. Sections 6 and 7: orders and delivery

**Now:** describe delivery charges, confirming an order, payment for material orders and inspecting deliveries.
**Problem:** none of that is available at launch.
**Proposed:** add this as the first paragraph of section 6, and put "This section applies only when ordering materials is available on Buy N Build." at the top of section 7.

```text
At launch, Buy N Build does not take orders or payments for building materials. Material prices shown are estimates. You send an enquiry, and the price, supply and any delivery are agreed directly between you and the seller.
```

### 10. Section 4, "Prohibited Conduct": objectionable content, reporting and blocking

**Now:** no general ban on objectionable content, and nothing about reporting or blocking.
**Problem:** Apple guideline 1.2 expects apps with user-posted content to have terms that forbid objectionable content and abusive users, a way to report, and a way to block.
**Proposed:** add to the list in section 4, then add the paragraph after it.

```text
- Post, upload or send anything that is illegal, obscene, sexually explicit, hateful, violent, threatening or harassing.
- Harass, threaten or abuse any person you find or contact through Buy N Build.
```

```text
We have no tolerance for objectionable content or abusive users. You can report a property listing from its page in the app, and block the person who posted it. You can report anything else to support@buynbuild.in. We review reports, remove content that breaks these terms, and suspend or close the accounts responsible.
```

Client or lawyer to confirm how fast you can promise to act on a report. Apple's guideline asks for timely responses.

## Last step

Change "last updated" on both pages to the day the new text goes live.
