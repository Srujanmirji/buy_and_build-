import type {
  ListingReportReceipt,
  ReportPageRequest,
  ReportedPageSummary,
  ResolvePageReportsRequest,
  ResolvePageReportsResult,
} from '@buybuild/contracts/types';

import type { AuditRepository } from '../../admin/audit.repository.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import type { PageReportsRepository, PageSubject } from './page-reports.repository.js';
import { MAX_OPEN_REPORTS } from '../../reports/subject-reports.js';

type Repository = Pick<PageReportsRepository, 'listOpen' | 'report' | 'resolve'>;

/**
 * People reporting a project or a builder, and staff closing the reports.
 *
 * Unlike a listing, nothing is hidden automatically: a project is taken down
 * through its own moderation, and a builder has no status to hide. A report
 * puts the page in the Abuse Queue, and that is all it does.
 */
export class PageReportsService {
  constructor(
    private readonly repository: Repository,
    private readonly audit?: Pick<AuditRepository, 'record'>,
  ) {}

  async report(
    subjectType: PageSubject,
    code: string,
    reporterUserId: string,
    input: ReportPageRequest,
  ): Promise<ListingReportReceipt> {
    const outcome = await this.repository.report({
      subjectType,
      code,
      reporterUserId,
      reason: input.reason,
      note: input.note?.trim() || null,
    });

    switch (outcome) {
      case 'not_found':
        throw subjectType === 'project'
          ? new NotFoundError('PROJECT_NOT_FOUND', 'No such project')
          : new NotFoundError('BUILDER_NOT_FOUND', 'No such builder');
      case 'own_page':
        throw new BadRequestError('CANNOT_REPORT_OWN_PAGE', `You cannot report your own ${subjectType}`);
      case 'already_reported':
        return { status: 'already_reported' };
      default:
        return { status: 'received' };
    }
  }

  async openReports(): Promise<ReportedPageSummary[]> {
    return (await this.repository.listOpen()).slice(0, MAX_OPEN_REPORTS).map((row) => ({
      ...row,
      firstReportedAt: row.firstReportedAt.toISOString(),
    }));
  }

  async resolve(body: ResolvePageReportsRequest, adminUserId: string): Promise<ResolvePageReportsResult> {
    const reportsClosed = await this.repository.resolve({ ...body, resolvedBy: adminUserId });
    if (reportsClosed === 0) throw new NotFoundError('NO_OPEN_REPORTS', 'That page has no open reports');

    await this.audit?.record({
      action: body.decision === 'dismiss' ? `${body.subjectType}.reports_dismissed` : `${body.subjectType}.reports_actioned`,
      actorUserId: adminUserId,
      detail: { reportsClosed },
      subjectType: body.subjectType,
      subjectId: body.subjectId,
    });

    return { reportsClosed };
  }
}
