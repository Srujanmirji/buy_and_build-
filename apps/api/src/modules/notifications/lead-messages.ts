import type { NotificationInput } from './notifications.service.js';

/*
 * What an owner is told when somebody asks for their number. Matches the table
 * in docs/architecture/notifications.md.
 *
 * Not who asked: a lock screen is not the place for a stranger's name, and the
 * number would be blanked by `prepare` anyway. Both are in the owner's leads,
 * behind sign-in.
 */
export function contactRevealed(reveal: {
  ownerUserId: string;
  buyerUserId: string;
  subjectType: 'listing' | 'provider' | 'project';
  subjectCode: string;
  subjectName: string;
}): NotificationInput {
  return {
    userId: reveal.ownerUserId,
    kind: 'contact_revealed',
    title: 'Someone asked for your number',
    body: `A buyer saw your number on ${reveal.subjectName}. Their name and number are in your leads.`,
    link: '/account/leads',
    // One person, one subject: the reveal itself is recorded once per pair.
    dedupeKey: `reveal:${reveal.subjectType}:${reveal.subjectCode}:${reveal.buyerUserId}`,
  };
}

/*
 * What a builder is told when a buyer sends an enquiry. As above, not who
 * asked or what they wrote: both are on the account page, behind sign-in.
 */
export function enquiryReceived(enquiry: {
  ownerUserId: string;
  buyerUserId: string;
  subjectType: 'listing' | 'provider' | 'project';
  subjectCode: string;
  subjectName: string;
}): NotificationInput {
  return {
    userId: enquiry.ownerUserId,
    kind: 'enquiry_received',
    title: 'New enquiry',
    body: `A buyer sent an enquiry about ${enquiry.subjectName}. Their message, name and number are on your account page.`,
    link: '/account/leads',
    // One enquiry per buyer per subject, so one notice.
    dedupeKey: `enquiry:${enquiry.subjectType}:${enquiry.subjectCode}:${enquiry.buyerUserId}`,
  };
}

/**
 * What a materials seller is told when a buyer asks them to call back. Not
 * the buyer's name or number — the notice can show on a lock screen — only
 * what it is about; the details are on the seller's enquiries page.
 */
export function materialEnquiryReceived(enquiry: {
  enquiryId: string;
  sellerUserId: string;
  productName: string | null;
  pincode: string;
}): NotificationInput {
  const about = enquiry.productName ?? 'your products';
  return {
    userId: enquiry.sellerUserId,
    kind: 'material_enquiry_received',
    title: 'New enquiry',
    body: `A buyer near ${enquiry.pincode} asked about ${about}. Call them back from your enquiries page.`,
    link: '/seller/enquiries',
    dedupeKey: `material-enquiry:${enquiry.enquiryId}`,
  };
}
