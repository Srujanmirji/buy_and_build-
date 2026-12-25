import { and, desc, eq, gte, ilike, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import type { Logger } from 'pino';

import { erasedPhone } from '../identity/erased-phone.js';
import { users } from '../identity/identity.schema.js';
import { auditEntries } from './audit.schema.js';

export interface NewAuditEntry {
  action: string;
  actorUserId: string;
  detail?: Record<string, unknown>;
  subjectId: string;
  subjectType: string;
}

/**
 * The table refuses updates and deletes, so a number written here would outlive
 * the account. `subjectId` says whose it is.
 */
function withoutPhone(detail: unknown): Record<string, unknown> {
  const { phone: _phone, ...rest } = (detail ?? {}) as Record<string, unknown>;
  return rest;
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
   * a double payout is worse. A missing line is still logged, with what the row
   * would have held, so it can be written back by hand.
   */
  async record(entry: NewAuditEntry): Promise<void> {
    try {
      await this.recordBefore(entry);
    } catch (error) {
      // Nothing to do here that would help the caller. The action stands.
      this.logger.error(
        { err: error, auditEntry: { ...entry, detail: withoutPhone(entry.detail) } },
        'admin audit entry not recorded',
      );
    }
  }

  /**
   * Records an access that must be logged before it happens, such as showing
   * a full bank account number. Throws instead of swallowing: here a missing
   * record means the thing should not happen at all, and nothing is done yet.
   */
  async recordBefore(entry: NewAuditEntry): Promise<void> {
    await this.database.insert(auditEntries).values({
      action: entry.action,
      actorUserId: entry.actorUserId,
      detail: withoutPhone(entry.detail),
      subjectId: entry.subjectId,
      subjectType: entry.subjectType,
    });
  }

  async list(
    limitOrFilter:
      | number
      | {
          action?: string;
          actor?: string;
          from?: Date;
          to?: Date;
          limit?: number;
          offset?: number;
        } = 100,
  ) {
    const filter = typeof limitOrFilter === 'number' ? { limit: limitOrFilter } : limitOrFilter;
    // phone_shared rows are kept for the daily cap on shared buyer numbers; not admin actions.
    const conditions: SQL[] = [ne(auditEntries.action, 'requirement.phone_shared')];
    if (filter.action) {
      conditions.push(ilike(auditEntries.action, `${filter.action}%`));
    }
    if (filter.actor) {
      const like = `%${filter.actor}%`;
      conditions.push(or(ilike(users.fullName, like), ilike(users.phone, like))!);
    }
    if (filter.from) conditions.push(gte(auditEntries.createdAt, filter.from));
    if (filter.to) conditions.push(lte(auditEntries.createdAt, filter.to));

    // The account an entry is about, for the number it has now. The CASE keeps
    // other kinds of subject id away from the uuid cast.
    const subject = alias(users, 'subject');
    const rows = await this.database
      .select({
        subjectPhone: subject.phone,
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
      .leftJoin(
        subject,
        sql`${subject.id} = case when ${auditEntries.subjectType} = 'user' and ${auditEntries.subjectId} ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then ${auditEntries.subjectId}::uuid end`,
      )
      .where(and(...conditions))
      .orderBy(desc(auditEntries.createdAt))
      .limit(Math.min(Math.max(filter.limit ?? 100, 1), 200))
      .offset(Math.max(filter.offset ?? 0, 0));

    return rows.map(({ subjectPhone, ...row }) => {
      if (row.subjectType !== 'user') return row;
      // Older rows stored the number; what is shown comes from the account only,
      // and a deleted account has none.
      const detail = withoutPhone(row.detail);
      if (subjectPhone && subjectPhone !== erasedPhone(row.subjectId)) detail.phone = subjectPhone;
      return { ...row, detail };
    });
  }
}
