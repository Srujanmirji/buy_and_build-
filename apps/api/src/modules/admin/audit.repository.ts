import { desc } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Logger } from 'pino';

import { users } from '../identity/identity.schema.js';
import { auditEntries } from './audit.schema.js';
import { eq } from 'drizzle-orm';

export interface NewAuditEntry {
  action: string;
  actorUserId: string;
  detail?: Record<string, unknown>;
  subjectId: string;
  subjectType: string;
}

/**
 * Records what admins do, and reads it back.
 *
 * Writes never throw outward — see `record`. Everything else about this is
 * ordinary.
 */
export class AuditRepository {
  constructor(
    private readonly database: NodePgDatabase,
    private readonly logger: Pick<Logger, 'error'>,
  ) {}

  /**
   * Records an action.
   *
   * Deliberately swallows its own failures. This is called after the thing it
   * describes has already happened — the withdrawal is settled, the listing is
   * approved — so throwing here would turn a completed action into an error
   * the admin sees, and tempt them to do it twice. A missing log line is bad;
   * a double payout is worse. A missing line is still logged, with everything
   * the row would have held, so it can be written back by hand.
   */
  async record(entry: NewAuditEntry): Promise<void> {
    try {
      await this.database.insert(auditEntries).values({
        action: entry.action,
        actorUserId: entry.actorUserId,
        detail: entry.detail ?? {},
        subjectId: entry.subjectId,
        subjectType: entry.subjectType,
      });
    } catch (error) {
      // Nothing to do here that would help the caller. The action stands.
      this.logger.error({ err: error, auditEntry: entry }, 'admin audit entry not recorded');
    }
  }

  async list(limit = 100) {
    return this.database
      .select({
        id: auditEntries.id,
        action: auditEntries.action,
        subjectType: auditEntries.subjectType,
        subjectId: auditEntries.subjectId,
        detail: auditEntries.detail,
        createdAt: auditEntries.createdAt,
        actorName: users.fullName,
        actorPhone: users.phone,
      })
      .from(auditEntries)
      .innerJoin(users, eq(auditEntries.actorUserId, users.id))
      .orderBy(desc(auditEntries.createdAt))
      .limit(limit);
  }
}
