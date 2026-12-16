import type { StaffRole } from '@buybuild/contracts/types';
import { ForbiddenError } from '../../platform/http/app-error.js';

/**
 * A verifier never decides their own application. Head admins are allowed;
 * omitted roles are treated as a verifier's, so a
 * caller cannot forget it open.
 */
export function refuseOwnReview(
  applicantId: string,
  reviewerId: string,
  reviewerStaffRoles?: readonly StaffRole[],
): void {
  const isHeadAdmin = Boolean(reviewerStaffRoles?.includes('head_admin'));
  if (applicantId === reviewerId && !isHeadAdmin) {
    throw new ForbiddenError(
      'CANNOT_REVIEW_OWN',
      'Someone else has to decide your own application.',
    );
  }
}
