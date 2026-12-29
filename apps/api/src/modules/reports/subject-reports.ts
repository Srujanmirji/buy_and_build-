import type {
  ListingReportReceipt,
  ReportPageRequest,
  ReportedPageSummary,
  ResolvePageReportsResult,
  ResolveSubjectReportsRequest,
} from '@buybuild/contracts/types';
import { zReportPageRequest, zResolveSubjectReportsRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import type { AuditRepository } from '../admin/audit.repository.js';
import { logIdentityAccessFirst } from '../admin/identity-access-log.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { ReportReason } from './report-reasons.js';

/**
 * Reports on a material or a service business: the same reasons and rules as a
 * project or builder report, kept by the module that owns the thing reported.
 * Each module brings a store over its own table; this is the shared part.
 */

export type ReportOutcome = 'not_found' | 'own_page' | 'already_reported' | 'received';

export interface OpenReportRow {
  subjectId: string;
  code: string;
  name: string;
  reason: string;
  note: string | null;
  createdAt: Date;
  /** The reported text, for kinds with no public page to read it on; each distinct one is shown. */
  content?: string | null;
  /** Who wrote it: leads only, where staff need it to block the account. */
  writtenBy?: { name: string | null; phone: string };
}

export interface SubjectReportsStore {
  report(input: { code: string; reporterUserId: string; reason: ReportReason; note: string | null }): Promise<ReportOutcome>;
  /** Open reports, oldest first, one row per report. */
  listOpen(): Promise<OpenReportRow[]>;
  /**
   * Closes every open report on one subject, and takes it down in the same
   * transaction when asked. The number closed; zero, and nothing taken down,
   * when there were none.
   */
  resolve(input: {
    subjectId: string;
    resolution: 'dismissed' | 'actioned';
    takeDownReason: string | null;
    resolvedBy: string;
  }): Promise<number>;
}

type SubjectType = 'material' | 'provider' | 'requirement' | 'response' | 'lead' | 'seller';

const NOT_FOUND: Record<SubjectType, () => NotFoundError> = {
  material: () => new NotFoundError('MATERIAL_NOT_FOUND', 'No such material'),
  provider: () => new NotFoundError('PROVIDER_NOT_FOUND', 'No such business'),
  requirement: () => new NotFoundError('REQUIREMENT_NOT_FOUND', 'No such requirement'),
  response: () => new NotFoundError('RESPONSE_NOT_FOUND', 'No such response'),
  lead: () => new NotFoundError('LEAD_NOT_FOUND', 'No such lead'),
  seller: () => new NotFoundError('SELLER_NOT_FOUND', 'No such seller.'),
};

/**
 * The most subjects one staff report list answers with, most-reported first.
 * The rest appear as these are dealt with.
 */
export const MAX_OPEN_REPORTS = 100;

/** Groups report rows into one summary per subject, most-reported first. */
export function summariseOpenReports(subjectType: ReportedPageSummary['subjectType'], rows: OpenReportRow[]): ReportedPageSummary[] {
  const bySubject = new Map<string, ReportedPageSummary>();
  const texts = new Map<string, Set<string>>();
  for (const row of rows) {
    const current = bySubject.get(row.subjectId) ?? {
      subjectType,
      subjectId: row.subjectId,
      code: row.code,
      name: row.name,
      openReports: 0,
      reasons: { wrong_info: 0, not_genuine: 0, abusive: 0 },
      notes: [],
      firstReportedAt: row.createdAt.toISOString(),
      ...(row.writtenBy === undefined ? {} : { writtenBy: row.writtenBy }),
    };
    const seen = texts.get(row.subjectId) ?? new Set<string>();
    if (row.content) texts.set(row.subjectId, seen.add(row.content));
    bySubject.set(row.subjectId, {
      ...current,
      ...(row.content === undefined ? {} : { content: [...seen].join('\n\n') || null }),
      openReports: current.openReports + 1,
      reasons: { ...current.reasons, [row.reason]: current.reasons[row.reason as ReportReason] + 1 },
      notes: row.note ? [...current.notes, row.note] : current.notes,
    });
  }
  return [...bySubject.values()].sort((a, b) => b.openReports - a.openReports);
}

/** People reporting one kind of subject, and staff closing or acting on the reports. */
const noOpenReports = () => new NotFoundError('NO_OPEN_REPORTS', 'That page has no open reports');

export class SubjectReportsService {
  constructor(
    private readonly subjectType: SubjectType,
    private readonly store: SubjectReportsStore,
    private readonly audit?: Pick<AuditRepository, 'record'> & Partial<Pick<AuditRepository, 'recordBefore'>>,
  ) {}

  async report(code: string, reporterUserId: string, input: ReportPageRequest): Promise<ListingReportReceipt> {
    const outcome = await this.store.report({
      code,
      reporterUserId,
      reason: input.reason,
      note: input.note?.trim() || null,
    });
    if (outcome === 'not_found') throw NOT_FOUND[this.subjectType]();
    if (outcome === 'own_page') {
      throw new BadRequestError('CANNOT_REPORT_OWN_PAGE', 'You cannot report your own page');
    }
    return { status: outcome };
  }

  async openReports(): Promise<ReportedPageSummary[]> {
    return summariseOpenReports(this.subjectType, await this.store.listOpen()).slice(0, MAX_OPEN_REPORTS);
  }

  async resolve(body: ResolveSubjectReportsRequest, adminUserId: string): Promise<ResolvePageReportsResult> {
    // Refused before anything is written, the audit entry included.
    if (this.subjectType === 'lead' && body.decision === 'take_down') {
      throw new BadRequestError('CANNOT_TAKE_DOWN_LEAD', 'A lead cannot be taken down: mark it actioned or dismiss it');
    }
    const takeDownReason = body.decision === 'take_down' ? body.reason?.trim() ?? '' : null;
    if (takeDownReason !== null && takeDownReason.length < 10) {
      throw new BadRequestError('TAKE_DOWN_REASON_REQUIRED', 'Say why it is being taken down, in at least 10 characters');
    }

    // A shop take-down is the admin's suspension, so as there: logged first, or not done.
    const suspends = this.subjectType === 'seller' && body.decision === 'take_down';
    if (suspends) {
      // Asked first, so a second press does not log a suspension that never happened.
      if (!(await this.store.listOpen()).some((row) => row.subjectId === body.subjectId)) throw noOpenReports();
      await logIdentityAccessFirst(this.audit ?? {}, {
        action: 'seller.suspended',
        actorUserId: adminUserId,
        detail: { reason: takeDownReason },
        subjectType: this.subjectType,
        subjectId: body.subjectId,
      });
    }

    const reportsClosed = await this.store.resolve({
      subjectId: body.subjectId,
      resolution: body.decision === 'dismiss' ? 'dismissed' : 'actioned',
      takeDownReason,
      resolvedBy: adminUserId,
    });
    if (reportsClosed === 0) throw noOpenReports();

    if (!suspends) {
      const action = { dismiss: 'reports_dismissed', actioned: 'reports_actioned', take_down: 'taken_down' }[body.decision];
      await this.audit?.record({
        action: `${this.subjectType}.${action}`,
        actorUserId: adminUserId,
        detail: takeDownReason === null ? { reportsClosed } : { reportsClosed, reason: takeDownReason },
        subjectType: this.subjectType,
        subjectId: body.subjectId,
      });
    }

    return { reportsClosed };
  }
}

type Reports = Pick<SubjectReportsService, 'openReports' | 'report' | 'resolve'>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

/**
 * `POST {reportPath}` for signed-in people, `/admin/reports` and
 * `/admin/reports/resolve` for staff. `reportPath` names its code `:code`.
 */
export function createSubjectReportsRouter(reportPath: string, reports: Reports, identity: Identity): Router {
  const router = Router();

  router.get('/admin/reports', async (request, response) => {
    await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator', 'support'])
      : identity.requireAdmin(readSessionToken(request)));
    response.status(200).json(await reports.openReports());
  });

  router.post('/admin/reports/resolve', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator'])
      : identity.requireAdmin(readSessionToken(request)));
    const parsed = zResolveSubjectReportsRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Say which page, and decide dismiss, actioned or take down. A take-down needs a reason of at least 10 characters');
    }
    response.status(200).json(await reports.resolve(parsed.data, admin.id));
  });

  router.post<{ code: string }>(reportPath, async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zReportPageRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Choose a reason: wrong details, not genuine, or abusive');
    }
    response.status(201).json(await reports.report(request.params.code, user.id, parsed.data));
  });

  return router;
}
