import { eq } from 'drizzle-orm';

import { ConflictError } from '../../platform/http/app-error.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { erasedPhone } from './identity.repository.js';
import { users } from './identity.schema.js';

/**
 * Locks an applicant's account before staff's decision on their application is
 * written, and refuses a decision the account can no longer take. Says whether
 * there is still somebody to tell about it.
 *
 * Call it before touching the application: deletion locks the account first
 * too, so the two wait for each other instead of deadlocking.
 *
 * `disabled_at` alone cannot tell a deleted account from one staff suspended,
 * and staff can clear it on either; only deletion replaces the phone. A
 * deleted applicant can only be rejected, as nobody is left to send more. A
 * suspended one can come back, so only approval is refused.
 */
export async function lockApplicant(
  tx: Executor,
  userId: string,
  decision: 'approved' | 'rejected' | 'more_info_required',
): Promise<{ canBeTold: boolean }> {
  const [user] = await tx
    .select({ phone: users.phone, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .for('share')
    .limit(1);

  const isDeleted = user === undefined || user.phone === erasedPhone(userId);
  if (isDeleted && decision !== 'rejected') {
    throw new ConflictError(
      'APPLICANT_DELETED',
      'This applicant has deleted their account. Reject the application to clear it.',
    );
  }
  if (!isDeleted && user.disabledAt !== null && decision === 'approved') {
    throw new ConflictError(
      'APPLICANT_SUSPENDED',
      'This applicant’s account is disabled. A Head Admin has to restore it before you can approve them.',
    );
  }
  return { canBeTold: !isDeleted };
}
