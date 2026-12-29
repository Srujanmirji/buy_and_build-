import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { builders, pageReports, projects, type PageReportReason } from '../estate.schema.js';

export type PageSubject = 'project' | 'builder';
export type PageReportOutcome = 'not_found' | 'own_page' | 'already_reported' | 'received';

export interface OpenPageReports {
  subjectType: PageSubject;
  subjectId: string;
  code: string;
  name: string;
  openReports: number;
  reasons: Record<PageReportReason, number>;
  notes: string[];
  firstReportedAt: Date;
}

/** Reports against projects and builders, and closing them. */
export class PageReportsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** The page behind a public project code or builder slug, and who runs it. Projects must be live. */
  private async findPage(subjectType: PageSubject, code: string) {
    if (subjectType === 'project') {
      const [row] = await this.database
        .select({ id: projects.id, ownerUserId: projects.postedByUserId })
        .from(projects)
        .where(and(eq(projects.projectCode, code), eq(projects.status, 'published')))
        .limit(1);
      return row ?? null;
    }
    const [row] = await this.database
      .select({ id: builders.id, ownerUserId: builders.managedByUserId })
      .from(builders)
      .where(eq(builders.slug, code))
      .limit(1);
    return row ?? null;
  }

  async report(input: {
    subjectType: PageSubject;
    code: string;
    reporterUserId: string;
    reason: PageReportReason;
    note: string | null;
  }): Promise<PageReportOutcome> {
    const page = await this.findPage(input.subjectType, input.code);
    if (page === null) return 'not_found';
    if (page.ownerUserId === input.reporterUserId) return 'own_page';

    const inserted = await this.database
      .insert(pageReports)
      .values({
        ...(input.subjectType === 'project' ? { projectId: page.id } : { builderId: page.id }),
        reporterUserId: input.reporterUserId,
        reason: input.reason,
        note: input.note,
      })
      // The partial unique indexes: one open report per person per page.
      .onConflictDoNothing()
      .returning({ id: pageReports.id });

    return inserted.length === 0 ? 'already_reported' : 'received';
  }

  /** Pages with open reports, most-reported first. Two reads, one per kind, never one per page. */
  async listOpen(): Promise<OpenPageReports[]> {
    const fields = {
      reason: pageReports.reason,
      note: pageReports.note,
      createdAt: pageReports.createdAt,
    };
    const [projectRows, builderRows] = await Promise.all([
      this.database
        .select({ ...fields, subjectId: projects.id, code: projects.projectCode, name: projects.name })
        .from(pageReports)
        .innerJoin(projects, eq(projects.id, pageReports.projectId))
        .where(isNull(pageReports.resolvedAt))
        .orderBy(asc(pageReports.createdAt))
        // A working maximum: closing reports brings the next ones in.
        .limit(1000),
      this.database
        .select({ ...fields, subjectId: builders.id, code: builders.slug, name: builders.name })
        .from(pageReports)
        .innerJoin(builders, eq(builders.id, pageReports.builderId))
        .where(isNull(pageReports.resolvedAt))
        .orderBy(asc(pageReports.createdAt))
        // A working maximum: closing reports brings the next ones in.
        .limit(1000),
    ]);

    const byPage = new Map<string, OpenPageReports>();
    const add = (subjectType: PageSubject, rows: typeof projectRows) => {
      for (const row of rows) {
        const key = `${subjectType}:${row.subjectId}`;
        const entry = byPage.get(key) ?? {
          subjectType,
          subjectId: row.subjectId,
          code: row.code,
          name: row.name,
          openReports: 0,
          reasons: { wrong_info: 0, not_genuine: 0, abusive: 0 },
          notes: [],
          firstReportedAt: row.createdAt,
        };
        entry.reasons[row.reason as PageReportReason] += 1;
        entry.openReports += 1;
        if (row.note) entry.notes.push(row.note);
        byPage.set(key, entry);
      }
    };
    add('project', projectRows);
    add('builder', builderRows);

    return [...byPage.values()].sort((a, b) => b.openReports - a.openReports);
  }

  /** Closes every open report on one page. The number closed; zero when there were none. */
  async resolve(input: {
    subjectType: PageSubject;
    subjectId: string;
    decision: 'dismiss' | 'actioned';
    resolvedBy: string;
  }): Promise<number> {
    const closed = await this.database
      .update(pageReports)
      .set({
        resolvedAt: new Date(),
        resolvedBy: input.resolvedBy,
        resolution: input.decision === 'dismiss' ? 'dismissed' : 'actioned',
      })
      .where(
        and(
          eq(input.subjectType === 'project' ? pageReports.projectId : pageReports.builderId, input.subjectId),
          isNull(pageReports.resolvedAt),
        ),
      )
      .returning({ id: pageReports.id });
    return closed.length;
  }
}
