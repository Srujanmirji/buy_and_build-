import { ForbiddenError } from '../../platform/http/app-error.js';

/**
 * A verifier never decides their own application. Admins are as before; an
 * omitted role is treated as a verifier's, so a caller cannot forget it open.
 */
export function refuseOwnReview(
  applicantId: string,
  reviewerId: string,
  reviewerRole?: string,
): void {
  if (applicantId === reviewerId && reviewerRole !== 'admin') {
    throw new ForbiddenError(
      'CANNOT_REVIEW_OWN',
      'Someone else has to decide your own application.',
    );
  }
}
