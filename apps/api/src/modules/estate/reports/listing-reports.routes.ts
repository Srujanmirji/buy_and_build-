import {
  zReportListingRequest,
  zResolveListingReportsRequest,
} from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { ListingReportsService } from './listing-reports.service.js';

type Reports = Pick<ListingReportsService, 'openReports' | 'report' | 'resolve'>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mounted under /v1/listings, beside the estate router. */
export function createListingReportsRouter(reports: Reports, identity: Identity): Router {
  const router = Router();

  // The admin routes first, so "admin" is never read as a listing code.
  router.get('/admin/reports', async (request, response) => {
    await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator', 'support'])
      : identity.requireAdmin(readSessionToken(request)));

    response.status(200).json(await reports.openReports());
  });

  router.post('/admin/:listingId/reports/resolve', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator'])
      : identity.requireAdmin(readSessionToken(request)));
    if (!UUID.test(request.params.listingId)) throw new NotFoundError('NOT_FOUND', 'Not found.');

    const parsed = zResolveListingReportsRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'decision must be dismiss or take_down');
    }

    response
      .status(200)
      .json(await reports.resolve(request.params.listingId, parsed.data, admin.id));
  });

  router.post('/:listingCode/reports', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    const parsed = zReportListingRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Choose a reason: listed by a broker, sold or rented, wrong details, not genuine, or abusive',
      );
    }

    response
      .status(201)
      .json(await reports.report(request.params.listingCode, user.id, parsed.data));
  });

  return router;
}
