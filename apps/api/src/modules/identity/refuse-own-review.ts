import type { StaffRole } from '@buybuild/contracts/types';
import { ForbiddenError } from '../../platform/http/app-error.js';

/**
 * A verifier never decides their own application. Head admins (and legacy
 * `admin`) are allowed; an omitted role is treated as a verifier's, so a
 * caller cannot forget it open.
 */
export function refuseOwnReview(
  applicantId: string,
  reviewerId: string,
  reviewerRole?: string,
  reviewerStaffRoles?: readonly StaffRole[],
): void {
  const isHeadAdmin =
    reviewerRole === 'admin' || Boolean(reviewerStaffRoles?.includes('head_admin'));
  if (applicantId === reviewerId && !isHeadAdmin) {
    throw new ForbiddenError(
      'CANNOT_REVIEW_OWN',
      'Someone else has to decide your own application.',
    );
  }
}
