import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { lockActiveAccount } from '../../identity/account-lock.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { requirementRemoved } from '../../notifications/requirement-messages.js';
import type {
  OpenReportRow,
  ReportOutcome,
  SubjectReportsStore,
} from '../../reports/subject-reports.js';
import { buyerRequirements, requirementReports, requirementResponses } from '../estate.schema.js';
import { RESPONDER_NAME, RequirementsRepository } from '../requirements/requirements.repository.js';

type Resolve = Parameters<SubjectReportsStore['resolve']>[0];

/** Far above what the fields allow; only keeps one row from growing without limit. */
const MAX_SNAPSHOT = 4000;
const snapshot = (text: string) => text.slice(0, MAX_SNAPSHOT) || null;

/** The columns every report row carries, whichever kind it is about. */
const REPORT = {
  reason: requirementReports.reason,
  note: requirementReports.note,
  createdAt: requirementReports.createdAt,
  content: requirementReports.content,
};

const closing = (input: Resolve) => ({
  resolvedAt: new Date(),
  resolvedBy: input.resolvedBy,
  resolution: input.resolution,
});

type NewReport = typeof requirementReports.$inferInsert;

/**
 * Saves one report, holding the reporter's account and then the thing reported,
 * the order deleting either uses. Nothing is kept once either is gone.
 */
async function insertReport(
  database: NodePgDatabase,
  report: NewReport,
  lockSubject: (tx: Executor) => Promise<unknown[]>,
): Promise<ReportOutcome> {
  return database.transaction(async (tx) => {
    if (!(await lockActiveAccount(tx, report.reporterUserId))) return 'not_found';
    if ((await lockSubject(tx)).length === 0) return 'not_found';
    const inserted = await tx
      .insert(requirementReports)
      .values(report)
      // The partial unique indexes: one open report per person per subject.
      .onConflictDoNothing()
      .returning({ id: requirementReports.id });
    return inserted.length === 0 ? 'already_reported' : 'received';
  });
}

/**
 * The row first, then its reports: deleting it, or its author's account, goes
 * down the same way, so a take-down waits instead of deadlocking.
 */
const lockRequirement = (tx: Executor, id: string, strength: 'update' | 'key share') =>
  tx
    .select({ id: buyerRequirements.id })
    .from(buyerRequirements)
    .where(eq(buyerRequirements.id, id))
    .for(strength);

const lockResponse = (tx: Executor, id: string, strength: 'update' | 'key share') =>
  tx
    .select({ id: requirementResponses.id })
    .from(requirementResponses)
    .where(eq(requirementResponses.id, id))
    .for(strength);

/** Reports on buyers' requirements, and closing them. */
export class RequirementReportsRepository implements SubjectReportsStore {
  constructor(
    private readonly database: NodePgDatabase,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
  ) {}

  async report(input: Parameters<SubjectReportsStore['report']>[0]): Promise<ReportOutcome> {
    const post = await new RequirementsRepository(this.database).findPostSeen(
      input.code,
      input.reporterUserId,
      {
        evenIfBlocked: true,
      },
    );
    if (!post) return 'not_found';
    if (post.userId === input.reporterUserId) return 'own_page';

    return insertReport(
      this.database,
      {
        requirementId: post.id,
        content: snapshot(
          [[...post.localities, post.city].join(', '), post.note].filter(Boolean).join('\n'),
        ),
        reporterUserId: input.reporterUserId,
        reason: input.reason,
        note: input.note,
      },
      (tx) => lockRequirement(tx, post.id, 'key share'),
    );
  }

  async listOpen(): Promise<OpenReportRow[]> {
    const rows = await this.database
      .select({
        ...REPORT,
        subjectId: buyerRequirements.id,
        city: buyerRequirements.city,
      })
      .from(requirementReports)
      .innerJoin(buyerRequirements, eq(buyerRequirements.id, requirementReports.requirementId))
      .where(isNull(requirementReports.resolvedAt))
      .orderBy(asc(requirementReports.createdAt));
    return rows.map(({ city, ...row }) => ({
      ...row,
      code: row.subjectId,
      name: `Requirement in ${city}`,
    }));
  }

  /**
   * A take-down removes the requirement, closed by its buyer or not, and tells
   * them why. Their account is locked first, the order its deletion uses: the
   * notification locks it too, through its foreign key.
   */
  async resolve(input: Resolve): Promise<number> {
    return this.database.transaction(async (tx) => {
      const [post] = await tx
        .select({ buyerUserId: buyerRequirements.userId })
        .from(buyerRequirements)
        .where(eq(buyerRequirements.id, input.subjectId));
      const isBuyerActive =
        input.takeDownReason !== null &&
        post !== undefined &&
        (await lockActiveAccount(tx, post.buyerUserId));
      await lockRequirement(tx, input.subjectId, 'update');
      const closed = await tx
        .update(requirementReports)
        .set(closing(input))
        .where(
          and(
            eq(requirementReports.requirementId, input.subjectId),
            isNull(requirementReports.resolvedAt),
          ),
        )
        .returning({ id: requirementReports.id });
      if (closed.length > 0 && input.takeDownReason !== null) {
        await tx
          .update(buyerRequirements)
          .set({ status: 'removed', removedReason: input.takeDownReason, updatedAt: new Date() })
          .where(eq(buyerRequirements.id, input.subjectId));
        if (post && isBuyerActive) {
          await this.notifications?.record(
            tx,
            requirementRemoved({ buyerUserId: post.buyerUserId, reason: input.takeDownReason }),
          );
        }
      }
      return closed.length;
    });
  }
}

/** Reports on responses to requirements, made by the buyer who received them. */
export class ResponseReportsRepository implements SubjectReportsStore {
  constructor(private readonly database: NodePgDatabase) {}

  async report(input: Parameters<SubjectReportsStore['report']>[0]): Promise<ReportOutcome> {
    const response = await new RequirementsRepository(this.database).findReceivedResponse(
      input.code,
      input.reporterUserId,
    );
    if (!response) return 'not_found';

    return insertReport(
      this.database,
      {
        responseId: response.id,
        content: snapshot(response.message),
        reporterUserId: input.reporterUserId,
        reason: input.reason,
        note: input.note,
      },
      (tx) => lockResponse(tx, response.id, 'key share'),
    );
  }

  async listOpen(): Promise<OpenReportRow[]> {
    const rows = await this.database
      .select({
        ...REPORT,
        subjectId: requirementResponses.id,
        responderName: RESPONDER_NAME,
      })
      .from(requirementReports)
      .innerJoin(requirementResponses, eq(requirementResponses.id, requirementReports.responseId))
      .where(isNull(requirementReports.resolvedAt))
      .orderBy(asc(requirementReports.createdAt));
    return rows.map(({ responderName, ...row }) => ({
      ...row,
      code: row.subjectId,
      name: `Response from ${responderName ?? 'member'}`,
    }));
  }

  /** A take-down hides the response. The row stays, so its author cannot post another. */
  async resolve(input: Resolve): Promise<number> {
    return this.database.transaction(async (tx) => {
      await lockResponse(tx, input.subjectId, 'update');
      const closed = await tx
        .update(requirementReports)
        .set(closing(input))
        .where(
          and(
            eq(requirementReports.responseId, input.subjectId),
            isNull(requirementReports.resolvedAt),
          ),
        )
        .returning({ id: requirementReports.id });
      if (closed.length > 0 && input.takeDownReason !== null) {
        await tx
          .update(requirementResponses)
          .set({ removedAt: new Date() })
          .where(
            and(
              eq(requirementResponses.id, input.subjectId),
              isNull(requirementResponses.removedAt),
            ),
          );
      }
      return closed.length;
    });
  }
}
