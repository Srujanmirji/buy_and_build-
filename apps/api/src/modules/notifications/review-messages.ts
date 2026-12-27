import { fit, type NotificationInput } from './notifications.service.js';

/*
 * What an admin's decision says to the person it was about. Matches the table
 * in docs/architecture/notifications.md.
 *
 * Reviewer feedback is quoted where it is written for the applicant — the
 * seller form asks "say what is wrong, so the applicant can fix it", and a
 * listing takedown requires "a customer-safe explanation". A support
 * response note is not quoted: it is the admin's own record of what was said,
 * shown on no customer screen, and a notification is not the place to start.
 * `prepare` blanks any phone number in what is quoted either way.
 */

export function sellerApplicationReviewed(
  status: 'approved' | 'rejected' | 'more_info_required',
  application: { userId: string; referenceNumber: string; reviewerFeedback: string | null },
): NotificationInput {
  const feedback = application.reviewerFeedback?.trim() || null;

  if (status === 'approved') {
    return {
      userId: application.userId,
      kind: 'seller_application_approved',
      title: 'You can start selling',
      // A materials seller is live from approval, with the products and
      // pincodes he applied with (seller/application-listing.ts).
      body: `Application ${application.referenceNumber} is approved. Your products are live for buyers in your delivery areas, and their enquiries will reach you here.`,
      link: '/seller',
    };
  }

  return {
    userId: application.userId,
    kind: status === 'rejected' ? 'seller_application_rejected' : 'seller_application_more_info',
    title: status === 'rejected' ? 'Application not approved' : 'We need a little more',
    body: feedback ?? `Application ${application.referenceNumber} needs your attention.`,
    link: '/seller',
  };
}

export function agentApplicationReviewed(
  status: 'approved' | 'rejected' | 'more_info_required',
  application: { userId: string; referenceNumber: string; reviewerFeedback: string | null },
): NotificationInput {
  const feedback = application.reviewerFeedback?.trim() || null;

  if (status === 'approved') {
    return {
      userId: application.userId,
      kind: 'agent_application_approved',
      title: 'You are a Buy N Build agent',
      body: `Application ${application.referenceNumber} is approved. Post properties and earn on every approved listing.`,
      link: '/agent/dashboard',
    };
  }

  return {
    userId: application.userId,
    kind: status === 'rejected' ? 'agent_application_rejected' : 'agent_application_more_info',
    title: status === 'rejected' ? 'Agent application not approved' : 'We need a little more',
    body: feedback ?? `Application ${application.referenceNumber} needs your attention.`,
    link: '/agent/application-status',
  };
}

/** Says a request was answered — not what the admin wrote down about it. */
export function supportAnswered(ticket: { userId: string; ticketCode: string }): NotificationInput {
  return {
    userId: ticket.userId,
    kind: 'support_replied',
    title: 'We answered your request',
    body: `Request ${ticket.ticketCode} has been answered.`,
    link: '/support',
  };
}

export function listingReviewed(
  status: 'published' | 'rejected',
  listing: { postedByUserId: string; listingCode: string; title: string; reviewerFeedback: string | null },
): NotificationInput {
  if (status === 'published') {
    return {
      userId: listing.postedByUserId,
      kind: 'listing_approved',
      title: 'Your listing is live',
      body: listing.title,
      link: `/properties/${listing.listingCode}`,
    };
  }

  return {
    userId: listing.postedByUserId,
    kind: 'listing_rejected',
    title: 'Listing not approved',
    body: listing.reviewerFeedback?.trim() || `"${listing.title}" was not approved.`,
    // Their own listings, where the reviewer's note is shown in full.
    link: '/sell/listed',
  };
}

/**
 * An admin took a listing down outside review, for a complaint that came by
 * phone or email. The reason is written for the owner; the notification is cut
 * to fit, and /sell/listed shows it in full. Which listing and what to do come
 * first, and a long title is shortened, so the cut only ever takes the reason.
 */
export function listingTakenDown(listing: {
  postedByUserId: string;
  title: string;
  reviewerFeedback: string;
}): NotificationInput {
  return {
    userId: listing.postedByUserId,
    kind: 'listing_rejected',
    title: 'Listing taken down',
    body: `"${fit(listing.title, 80)}" is off the site. You can post it again once this is fixed: ${listing.reviewerFeedback.trim()}`,
    link: '/sell/listed',
  };
}

/**
 * Staff looked at the ownership documents and need something else: they were
 * not accepted, or more are needed. The listing itself is untouched.
 *
 * Reuses `listing_rejected`: the kind list is a database check, and a new kind
 * is a migration this notice does not justify. The title says what happened.
 */
export function listingDocumentsReviewed(review: {
  postedByUserId: string;
  listingCode: string;
  outcome: 'rejected' | 'more_needed';
  reason: string;
}): NotificationInput {
  return {
    userId: review.postedByUserId,
    kind: 'listing_rejected',
    title: review.outcome === 'rejected' ? 'Ownership documents not accepted' : 'More documents needed',
    body: `${review.listingCode}: ${review.reason}`,
    link: '/sell/listed',
  };
}

/** An admin took one photo off a live listing; the rest of the listing stays up. */
export function listingPhotoRemoved(listing: {
  postedByUserId: string;
  listingCode: string;
  kind: 'photo' | 'floor_plan' | 'video' | 'voice_over';
  reason: string;
}): NotificationInput {
  const what = { photo: 'photo', floor_plan: 'floor plan', video: 'video', voice_over: 'voice-over' }[listing.kind];
  return {
    userId: listing.postedByUserId,
    kind: 'listing_photo_removed',
    title: `A ${what} was removed`,
    body: `We removed a ${what} from ${listing.listingCode}: "${listing.reason}"`,
    link: '/sell/listed',
  };
}

/**
 * Enough buyers reported a listing that it is hidden until someone checks it.
 *
 * Says neither who reported it nor why: naming a reason invites the poster to
 * guess the reporter, and the reporter is often a neighbour or a tenant.
 */
export function listingPaused(listing: { postedByUserId: string; title: string }): NotificationInput {
  return {
    userId: listing.postedByUserId,
    kind: 'listing_paused',
    title: 'Listing paused for a check',
    body: `Buyers reported "${listing.title}". It is hidden from search while our team checks it.`,
    link: '/sell/listed',
  };
}

/** The check found nothing wrong; the listing is live again. */
export function listingRestored(listing: {
  postedByUserId: string;
  listingCode: string;
  title: string;
}): NotificationInput {
  return {
    userId: listing.postedByUserId,
    kind: 'listing_restored',
    title: 'Your listing is live again',
    body: `We checked "${listing.title}" and it is back in search.`,
    link: `/properties/${listing.listingCode}`,
  };
}

/**
 * A builder's project after review. Approved links to the live page; sent back
 * or taken down links to their own form, where the reviewer's note is shown.
 */
export function projectReviewed(
  status: 'published' | 'changes_required' | 'archived',
  project: { id: string; postedByUserId: string; projectCode: string; name: string; reviewerFeedback: string | null },
): NotificationInput {
  const note = project.reviewerFeedback?.trim();
  if (status === 'published') {
    return {
      userId: project.postedByUserId,
      kind: 'project_reviewed',
      title: 'Your project is live',
      body: project.name,
      link: `/properties/projects/${project.projectCode}`,
    };
  }
  return {
    userId: project.postedByUserId,
    kind: 'project_reviewed',
    title: status === 'changes_required' ? 'Changes needed on your project' : 'Project taken down',
    body: note || `"${project.name}" needs attention.`,
    link: `/agent/projects/${project.id}`,
  };
}
