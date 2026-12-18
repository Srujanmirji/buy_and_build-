import type { NotificationInput } from './notifications.service.js';

/*
 * What a buyer is told when someone responds to their requirement. Matches the
 * table in docs/architecture/notifications.md. Not who responded or what they
 * wrote: both are on the account page, behind sign-in.
 */
export function requirementResponded(response: {
  buyerUserId: string;
  requirementId: string;
  responderUserId: string;
  city: string;
}): NotificationInput {
  return {
    userId: response.buyerUserId,
    kind: 'requirement_response',
    title: 'New response to your requirement',
    body: `Someone responded to what you are looking for in ${response.city}.`,
    link: '/properties/requirements/mine',
    dedupeKey: `requirement:${response.requirementId}:${response.responderUserId}`,
  };
}
