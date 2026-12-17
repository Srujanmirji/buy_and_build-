import { zReportPageRequest, zResolvePageReportsRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { PageReportsService } from './page-reports.service.js';

type Reports = Pick<PageReportsService, 'openReports' | 'report' | 'resolve'>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

const REASON_HINT = 'Choose a reason: wrong details, not genuine, or abusive';

/** Mounted under /v1/projects, after the projects router. None of these responses is cached. */
export function createPageReportsRouter(reports: Reports, identity: Identity): Router {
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
    const parsed = zResolvePageReportsRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Say which project or builder, and decide dismiss or actioned',
      );
    }
    response.status(200).json(await reports.resolve(parsed.data, admin.id));
  });

  router.post<{ projectCode: string }>('/public/:projectCode/reports', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zReportPageRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', REASON_HINT);
    response.status(201).json(await reports.report('project', request.params.projectCode, user.id, parsed.data));
  });

  router.post<{ slug: string }>('/builders/:slug/reports', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zReportPageRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', REASON_HINT);
    response.status(201).json(await reports.report('builder', request.params.slug, user.id, parsed.data));
  });

  return router;
}
