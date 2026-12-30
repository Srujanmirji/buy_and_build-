/**
 * Structured content for the platform's public legal documents.
 *
 * Content lives here rather than inside JSX so the pages stay presentational
 * and the wording can be reviewed (or replaced by counsel) without touching
 * component code.
 *
 * Indian IT Rules, 2021 require a named grievance officer with a reachable
 * address to be published on the platform (see contact-details).
 */

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  subtitle: string;
  lastUpdated: string;
  intro: string;
  sections: LegalSection[];
}

// The values live in one place with everything else the site shows a
// customer; re-exported here so the legal pages' imports still work.
import {
  COMPANY_CIN,
  COMPANY_GSTIN,
  COMPANY_NAME,
  GRIEVANCE_OFFICER,
  REGISTERED_ADDRESS,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  isPlaceholder,
} from '../../shared/lib/contact-details';

export { REGISTERED_ADDRESS, SUPPORT_EMAIL, SUPPORT_PHONE, isPlaceholder };

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy Policy',
  subtitle: 'How Buy N Build collects, uses, and protects your personal data',
  lastUpdated: '30 December 2026',
  intro:
    `Buy N Build is operated by ${COMPANY_NAME} (CIN ${COMPANY_CIN}), registered office: ${REGISTERED_ADDRESS}. It runs a marketplace for property listings, construction materials, and local trade services across India. This policy explains what personal data we collect, why we collect it, how long we keep it, and the rights you have over it. It is written to align with the Digital Personal Data Protection Act, 2023 (DPDP Act) and the Information Technology (Reasonable Security Practices) Rules, 2011.`,
  sections: [
    {
      id: 'data-we-collect',
      heading: '1. Data We Collect',
      paragraphs: [
        'We collect only the data needed to operate the marketplace, verify the people on it, and complete transactions. We group it into four categories:',
      ],
      bullets: [
        'Account data — your name, mobile number, email address, preferred language, and city. Mobile numbers are verified by one-time password (OTP).',
        'Identity and verification data — for sellers, service providers, real-estate agents, and property owners who choose to get verified: Aadhaar number, PAN, address proof, agency registration documents, and authorisation letters.',
        'Transaction data — orders for construction materials, delivery addresses and schedules, invoices, and payment confirmations received from our payment processor.',
        'Usage data — pages viewed, searches and filters applied, contact-reveal events, and device or browser information used for security and fraud prevention.',
      ],
    },
    {
      id: 'identity-documents',
      heading: '2. How We Handle Aadhaar, PAN, and KYC Documents',
      paragraphs: [
        'Identity documents are collected solely to verify that sellers, service providers, agents, and property owners on the platform are real, traceable businesses or individuals. They are never used for advertising, profiling, or sold to anyone.',
        'The Aadhaar numbers and PANs you type are masked wherever they are shown back to you or to our team; you see your own in full only while you are entering it. We keep only the last four digits of an Aadhaar number, never the whole number. Your PAN is stored encrypted. When a service business sends its PAN card for verification, our team can view that PAN in full to compare it with the card, and each such view is recorded. Uploaded documents show the numbers printed on them, so they are kept in private storage that only authorised staff can open to verify you, and each time staff open them it is recorded in an audit log.',
        'We do not store your full Aadhaar number, PAN, or bank account number in your browser. Onboarding drafts saved on your device contain only masked values and non-sensitive form progress.',
        'Where we offer verification through DigiLocker or MeriPehchaan, it is optional to connect and happens only with your consent. We use what is shared only to verify you. From that check we keep your verified name, the last four digits of your Aadhaar number, whether your PAN matched, the DigiLocker reference and the date; we do not keep your Aadhaar number or the document.',
        `We keep that record while your account is open and delete it when you delete your account. To withdraw consent sooner, write to ${SUPPORT_EMAIL}; we will delete the record and remove the Verified badge it gave you.`,
        'You may ask us to delete verification documents once verification is complete, subject to the retention periods described in section 7.',
      ],
    },
    {
      id: 'contact-reveal',
      heading: '3. Contact Details and the Reveal System',
      paragraphs: [
        'Phone numbers on listings are gated. A listing contact is either locked, unlocked for you, or public because the owner chose to publish it.',
        'When a contact is locked, the phone number is not sent to your browser at all — it is withheld at the server, not merely hidden visually. Revealing a contact is a deliberate, authenticated action that we record.',
        'When you reveal a contact, we log the event and share your name and mobile number with that seller, agent, or service provider so they can respond to your enquiry. They become an independent controller of that information and their own privacy practices apply to how they use it. You can view every reveal you have made in your account history.',
      ],
    },
    {
      id: 'why-we-use-it',
      heading: '4. Why We Use Your Data',
      paragraphs: ['We process personal data for the following purposes:'],
      bullets: [
        'To create and secure your account, and to authenticate you by OTP.',
        'To show relevant listings for your city and search criteria.',
        'To check material sellers and agents, and service providers who ask for the Verified badge.',
        'To process material orders, arrange delivery, and issue GST-compliant tax invoices.',
        'To connect buyers with sellers when a contact reveal is requested.',
        'To detect fraud, abuse, duplicate listings, and misrepresented properties.',
        'To meet applicable legal, tax, and regulatory obligations.',
      ],
    },
    {
      id: 'sharing',
      heading: '5. Who We Share Data With',
      paragraphs: ['We do not sell personal data. We share it only in these situations:'],
      bullets: [
        'With the seller, agent, or service provider whose contact you deliberately revealed or whom you enquired with.',
        'With payment processors to complete a transaction. Card and banking credentials you pay with are handled by the processor and never stored by us. The one exception is the bank account an agent gives us for referral payouts: its number is stored encrypted, shown to you only as its last four digits, and each time our team views it in full to make a payment is recorded.',
        'With logistics partners, limited to the delivery address and contact needed to complete a material delivery.',
        'With the providers that run parts of the service for us: MSG91 (one-time passwords), Cashfree (payments), Google Maps (location search) and Cloudflare (file storage). Some providers may process data outside India.',
        'With professional advisers, auditors, and infrastructure providers bound by confidentiality obligations.',
        'With law enforcement or regulators where we are legally required to respond to a valid, lawful request.',
      ],
    },
    {
      id: 'your-rights',
      heading: '6. Your Rights',
      paragraphs: [
        'Under the DPDP Act you have the right to access the personal data we hold about you, to correct data that is inaccurate or incomplete, to request erasure, to withdraw consent you previously gave, and to nominate another person to exercise these rights on your behalf.',
        `To exercise any of these rights, write to ${SUPPORT_EMAIL} from your registered email address. We respond within 30 days. Withdrawing consent for identity verification will mean we can no longer keep your seller or agent account active.`,
        `If we have not resolved your concern, first raise it with our Grievance Officer; you may then complain to the Data Protection Board of India as the DPDP Act provides.`,
      ],
    },
    {
      id: 'retention',
      heading: '7. How Long We Keep Data',
      paragraphs: [
        'We keep account data for as long as your account is active. After you close your account we delete or anonymise personal data within 90 days, with two exceptions.',
        'Transaction and invoice records are retained for eight years to meet Indian tax and accounting requirements. Verification records for agents and sellers are retained for the period required by applicable law and anti-fraud rules. These retained records are locked down and used only to answer a legal or regulatory query.',
      ],
    },
    {
      id: 'security',
      heading: '8. Security',
      paragraphs: [
        'We use encryption in transit, and we encrypt PANs and payout account numbers ourselves before storing them. Identity documents are open only to authorised staff, every access to them is recorded in an audit log, and sign-in is rate limited.',
        'No system is perfectly secure. If a breach affects your personal data, we will notify you and the Data Protection Board of India as required by law. Please report any suspected vulnerability or account compromise to us immediately.',
      ],
    },
    {
      id: 'cookies',
      heading: '9. Cookies and Local Storage',
      paragraphs: [
        'We always use essential browser storage for keeping you signed in, remembering your selected city, saving onboarding progress so you do not lose a partly completed form, and remembering your cookie choices.',
        'We also remember your choice of light, dark or system appearance. This choice stays in your browser and is not sent to us.',
        'We also keep your recently viewed homes, homes you chose to compare and saved searches in your browser, so you can find them again.',
        'Optional analytics storage is disabled until you allow it. You can accept, reject, or change that choice at any time through Cookie settings in the footer. Clearing your browser storage will reset your choice, sign you out, and discard saved drafts.',
      ],
    },
    {
      id: 'children',
      heading: "10. Children's Data",
      paragraphs: [
        'The platform is not intended for anyone under 18. We do not knowingly collect data from children. If you believe a child has provided us personal data, contact us and we will delete it.',
      ],
    },
    {
      id: 'grievance',
      heading: '11. Grievance Officer',
      paragraphs: [
        'In accordance with the Information Technology Act, 2000 and the rules made under it, the contact details of our Grievance Officer are:',
      ],
      bullets: [
        `Name: ${GRIEVANCE_OFFICER}`,
        `Email: ${SUPPORT_EMAIL}`,
        ...(SUPPORT_PHONE ? [`Phone: ${SUPPORT_PHONE}`] : []),
        `Address: ${REGISTERED_ADDRESS}`,
        'Acknowledgement within 24 hours; resolution within 15 days.',
      ],
    },
    {
      id: 'changes',
      heading: '12. Changes to This Policy',
      paragraphs: [
        'We may update this policy as the platform evolves or the law changes. The "last updated" date at the top always reflects the current version. If a change materially affects how we use your data, we will notify you in the app or by email before it takes effect.',
      ],
    },
  ],
};

export const TERMS_OF_SERVICE: LegalDocument = {
  title: 'Terms of Service',
  subtitle: 'The agreement between you and Buy N Build',
  lastUpdated: '23 December 2026',
  intro:
    `These terms are an agreement between you and ${COMPANY_NAME} (CIN ${COMPANY_CIN}, GSTIN ${COMPANY_GSTIN}), which operates Buy N Build. They govern your use of the platform. By creating an account, browsing listings, ordering materials, or listing a property or service, you agree to them. Please read the sections on our role as an intermediary and on listing accuracy carefully — they define what we are and are not responsible for. Our Privacy Policy (buynbuild.in/privacy) explains how we handle your personal data and forms part of these terms.`,
  sections: [
    {
      id: 'our-role',
      heading: '1. Our Role',
      paragraphs: [
        'Buy N Build is an intermediary. We operate a venue where buyers, property owners, agents, material dealers, and trade professionals find each other. We are not the seller of listed properties, not the manufacturer of listed materials, and not the provider of listed services.',
        'Contracts for a property, a material order, or a service are formed directly between you and the counterparty. We verify identity and moderate listings, but verification is a reasonable-effort check — it is not a guarantee of quality, title, workmanship, or the outcome of any transaction.',
      ],
    },
    {
      id: 'eligibility',
      heading: '2. Eligibility and Accounts',
      paragraphs: [
        'You must be at least 18 and legally able to enter into contracts. You are responsible for everything done through your account and for keeping your credentials and OTPs confidential. Never share an OTP with anyone, including someone claiming to be from our support team — we will never ask for it.',
        'One person or business should hold one account. We may suspend duplicate or impersonating accounts.',
      ],
    },
    {
      id: 'listings',
      heading: '3. Listing Rules',
      paragraphs: [
        'If you list a property, material, or service, you are responsible for the accuracy of what you publish. By listing, you confirm that:',
      ],
      bullets: [
        'You own the item or are authorised by the owner to list it, and can produce that authorisation on request.',
        'Photographs and floor plans depict the actual property or product being offered.',
        'Prices, areas, availability, and possession status are accurate and current.',
        'The listing does not discriminate on the basis of religion, caste, region, gender, marital status, or diet — such listings are removed.',
      ],
    },
    {
      id: 'prohibited',
      heading: '4. Prohibited Conduct',
      paragraphs: ['You agree not to:'],
      bullets: [
        'Post false, misleading, duplicated, or bait listings, or list a property you cannot actually transact.',
        'Scrape, harvest, or bulk-extract listings, contact details, or any other platform data.',
        'Circumvent the contact-reveal system or resell revealed contact details.',
        'Upload forged, altered, or borrowed identity or authorisation documents.',
        'Use revealed contact details for unsolicited marketing unrelated to the enquiry.',
        'Interfere with the platform’s operation, security, or availability.',
        'Post or send content that is abusive, threatening, hateful, sexually explicit, fraudulent or spam.',
      ],
    },
    {
      id: 'verification',
      heading: '5. Verification and Moderation',
      paragraphs: [
        'Material sellers and agents go through identity checks before they can sell or use the agent workspace. Owners’ listings and service businesses go live at once and may be reviewed after. We may request additional documents, pause a listing pending review, require corrections, or reject an application.',
        'You may choose to verify your identity through DigiLocker or MeriPehchaan where we offer it. We access only what you consent to share, and only to verify you. A Verified badge means that check passed; it does not guarantee title, quality or the outcome of a transaction.',
        'We may remove listings and suspend accounts that breach these terms. Where we take action against your listing, we tell you the reason and, where the issue is fixable, what to correct. You may respond through the support centre.',
      ],
    },
    {
      id: 'pricing',
      heading: '6. Pricing and Payments',
      paragraphs: [
        'Prices displayed are in Indian Rupees and include applicable taxes unless stated otherwise. Delivery charges for construction materials depend on distance, quantity, and site access, and are shown before you confirm an order.',
        'Using Buy N Build is free while we launch: browsing, comparing, contacting sellers and listing cost nothing. Where a plan shows a price, that price is not charged during the launch. If we start charging for a feature, we will show you the price and ask for your agreement before we charge you.',
        'Payments for material orders are handled by our payment processor.',
      ],
    },
    {
      id: 'delivery',
      heading: '7. Material Orders and Delivery',
      paragraphs: [
        'Delivery windows are estimates. Construction material delivery depends on site accessibility for heavy vehicles, and you are responsible for ensuring access and for someone being present to receive and inspect the consignment.',
        'Inspect materials on delivery and record any shortage, damage, or batch discrepancy at the time of receipt. Raise disputes through the support centre with the order reference and photographs.',
      ],
    },
    {
      id: 'liability',
      heading: '8. Disclaimers and Limitation of Liability',
      paragraphs: [
        'The platform is provided on an "as is" basis. We do not warrant that listings are error-free, that a property has clear title, that a service provider will perform to your expectations, or that the platform will be uninterrupted.',
        'Do your own due diligence before committing money: verify title documents and encumbrance certificates through a qualified advocate, confirm the seller has authority to transact, and inspect materials on delivery.',
        'To the extent permitted by law, our aggregate liability arising out of your use of the platform is limited to the amount you paid us in fees during the twelve months before the claim. We are not liable for indirect or consequential loss, including lost profit or lost opportunity.',
      ],
    },
    {
      id: 'ip',
      heading: '9. Intellectual Property',
      paragraphs: [
        'The platform, its design, and its content are owned by Buy N Build or its licensors. Content you upload remains yours, but you grant us a non-exclusive, royalty-free licence to host, display, resize, and distribute it for the purpose of operating and promoting the marketplace.',
        'Do not upload content you do not have the rights to, including photographs taken from other listing sites.',
      ],
    },
    {
      id: 'termination',
      heading: '10. Suspension and Termination',
      paragraphs: [
        'You may close your account at any time. We may suspend or terminate an account for breach of these terms, fraudulent activity, or where required by law. Sections covering liability, intellectual property, and governing law survive termination.',
      ],
    },
    {
      id: 'governing-law',
      heading: '11. Governing Law and Disputes',
      paragraphs: [
        'These terms are governed by the laws of India. Disputes are subject to the exclusive jurisdiction of the competent courts at Hubballi, Karnataka, where our registered office is.',
        `Before starting formal proceedings, please raise the issue with our support team at ${SUPPORT_EMAIL} so we have a chance to resolve it.`,
      ],
    },
    {
      id: 'contact-terms',
      heading: '12. Contact',
      paragraphs: [
        `Questions about these terms can be sent to ${SUPPORT_EMAIL} or raised through the support centre.`,
        `Grievance Officer: ${GRIEVANCE_OFFICER}, ${SUPPORT_EMAIL}, ${REGISTERED_ADDRESS}. Acknowledgement within 24 hours; resolution within 15 days.`,
      ],
    },
  ],
};
