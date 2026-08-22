import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import { BadRequestError, NotFoundError } from '../../src/http/app-error.js';
import { startOfMonth } from '../../src/time/month.js';
import type { GeoRepository } from '../geo/geo.repository.js';
import type { PremiumService } from '../premium/premium.service.js';
import type { AdminRepository } from './admin.repository.js';
import type { AuditRepository } from './audit.repository.js';

type Geo = Pick<
  GeoRepository,
  'deleteDeliveryRate' | 'findByPincode' | 'listDeliveryRates' | 'upsertDeliveryRate'
>;

/** Money in, money out — validated here rather than trusted from the console. */
function readRateBody(body: unknown): {
  baseFeePaise: number;
  freeAbovePaise: number | null;
  isServiceable: boolean;
} {
  const source = (body ?? {}) as Record<string, unknown>;

  const baseFeePaise = Number(source.baseFeePaise);
  if (!Number.isInteger(baseFeePaise) || baseFeePaise < 0) {
    throw new BadRequestError('INVALID_FEE', 'The delivery fee must be a whole number of paise.');
  }

  const rawFreeAbove = source.freeAbovePaise;
  const freeAbovePaise =
    rawFreeAbove === null || rawFreeAbove === undefined ? null : Number(rawFreeAbove);
  if (freeAbovePaise !== null && (!Number.isInteger(freeAbovePaise) || freeAbovePaise < 0)) {
    throw new BadRequestError(
      'INVALID_FREE_ABOVE',
      'The free-delivery threshold must be a whole number of paise.',
    );
  }

  if (typeof source.isServiceable !== 'boolean') {
    throw new BadRequestError('INVALID_SERVICEABLE', 'Serviceability must be true or false.');
  }

  return { baseFeePaise, freeAbovePaise, isServiceable: source.isServiceable };
}

type Identity = Pick<IdentityService, 'requireAdmin'>;

/** Admin-gated server-side. Hiding the tab only ever hid the tab. */
export function createAdminRouter(
  repository: AdminRepository,
  identity: Identity,
  audit: Pick<AuditRepository, 'list' | 'record'>,
  geo: Geo,
  premium: Pick<PremiumService, 'getForAdmin' | 'save'>,
): Router {
  const router = Router();

  router.get('/overview', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await repository.getOverview());
  });

  router.get('/kyc-queue', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await repository.listPendingKyc());
  });

  router.get('/audit-log', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await audit.list());
  });

  router.get('/delivery-areas', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    const rows = await geo.listDeliveryRates();

    response.status(200).json(
      rows.map((row) => ({
        pincode: row.pincode,
        district: row.district,
        state: row.state,
        baseFeePaise: Number(row.baseFeePaise),
        freeAbovePaise: row.freeAbovePaise === null ? null : Number(row.freeAbovePaise),
        isServiceable: row.isServiceable,
        updatedAt: row.updatedAt.toISOString(),
      })),
    );
  });

  router.put('/delivery-areas/:pincode', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
    const { pincode } = request.params;

    // The pincode has to be one India Post knows, or the row would name a place
    // that does not exist and the foreign key would fail with a 500 instead.
    const place = await geo.findByPincode(pincode);
    if (place === null) {
      throw new NotFoundError('UNKNOWN_PINCODE', `${pincode} is not an Indian pincode.`);
    }

    const body = readRateBody(request.body);
    const saved = await geo.upsertDeliveryRate({ pincode, ...body });

    await audit.record({
      actorUserId: admin.id,
      action: 'delivery_area.changed',
      subjectType: 'pincode',
      subjectId: pincode,
      detail: { district: place.district, state: place.state, ...body },
    });

    response.status(200).json({
      pincode: saved.pincode,
      district: place.district,
      state: place.state,
      baseFeePaise: Number(saved.baseFeePaise),
      freeAbovePaise: saved.freeAbovePaise === null ? null : Number(saved.freeAbovePaise),
      isServiceable: saved.isServiceable,
      updatedAt: saved.updatedAt.toISOString(),
    });
  });

  router.delete('/delivery-areas/:pincode', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
    const { pincode } = request.params;

    const removed = await geo.deleteDeliveryRate(pincode);
    if (removed === null) {
      throw new NotFoundError('NO_SUCH_RATE', `No delivery rate is set for ${pincode}.`);
    }

    await audit.record({
      actorUserId: admin.id,
      action: 'delivery_area.removed',
      subjectType: 'pincode',
      subjectId: pincode,
      detail: {},
    });

    response.status(204).end();
  });

  router.get('/ledger', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json({
      ...(await repository.getLedger(startOfMonth(new Date()))),
      // Membership is not something anyone can buy yet — there is no
      // subscription table and no payment flow behind it. Reporting it as an
      // explicit zero is the difference between "nothing sold" and "we forgot
      // to count it".
      membershipRevenuePaise: 0,
      isMembershipOnSale: (await premium.getForAdmin()).isEnabled,
    });
  });

  router.get('/premium', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await premium.getForAdmin());
  });

  router.put('/premium', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    const before = await premium.getForAdmin();
    const after = await premium.save(request.body, admin.id);

    await audit.record({
      actorUserId: admin.id,
      action: 'premium.settings.changed',
      subjectType: 'premium_settings',
      subjectId: 'global',
      detail: { before, after },
    });

    response.status(200).json(after);
  });

  return router;
}
