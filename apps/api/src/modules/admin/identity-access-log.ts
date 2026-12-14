import { ServiceUnavailableError } from '../../platform/http/app-error.js';
import type { AuditRepository, NewAuditEntry } from './audit.repository.js';

/**
 * Records a look at someone's identity documents before it happens. If the
 * record cannot be written, nothing is shown: the privacy policy promises that
 * every access is recorded, and an access nobody can account for later is the
 * one that matters.
 */
export async function logIdentityAccessFirst(
  audit: Partial<Pick<AuditRepository, 'recordBefore'>>,
  entry: NewAuditEntry,
): Promise<void> {
  try {
    if (!audit.recordBefore) throw new Error('no audit log to record this in');
    await audit.recordBefore(entry);
  } catch (error) {
    // The cause goes to the log, so an outage can be told from a broken table.
    throw new ServiceUnavailableError(
      'AUDIT_UNAVAILABLE',
      'This cannot be shown right now. Try again.',
      { cause: error },
    );
  }
}
