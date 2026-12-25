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

/** What a responder is told when the buyer answers them. The number stays behind sign-in. */
export function requirementAnswered(answer: {
  responderUserId: string;
  responseId: string;
  city: string;
}): NotificationInput {
  return {
    userId: answer.responderUserId,
    kind: 'requirement_answered',
    title: 'A buyer answered you',
    body: `A buyer answered what you sent about their requirement in ${answer.city}.`,
    link: '/properties/requirements',
    dedupeKey: `requirement-answer:${answer.responseId}`,
  };
}

/**
 * Staff took the buyer's requirement off the board. The reason is written for
 * the buyer; their requirements page shows it in full.
 *
 * Reuses `requirement_response`: the kind list is a database check, and a new
 * kind is a migration this notice does not justify. The title says what happened.
 */
export function requirementRemoved(requirement: { buyerUserId: string; reason: string }): NotificationInput {
  return {
    userId: requirement.buyerUserId,
    kind: 'requirement_response',
    title: 'Your requirement was removed',
    body: requirement.reason,
    link: '/properties/requirements/mine',
  };
}
