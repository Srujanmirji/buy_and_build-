import {
  zAdminListing,
  zAdminMembership,
  zSetSellerCommissionBody,
  zSetSellerStatusRequest,
  zSetStaffRolesRequest,
  zSetUserBlockedRequest,
} from '@buybuild/contracts/schemas';
import type { FiscalMode, RevenueGranularity, StaffRole } from '@buybuild/contracts/types';
import { Router, type Request, type RequestHandler } from 'express';

import { erasedPhone } from '../identity/erased-phone.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { effectiveStaffRoles, hasAnyStaffRole } from '../identity/staff-roles.js';
import { inlineDisposition } from '../../platform/http/content-disposition.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { sendStream } from '../../platform/http/send-stream.js';
import { startOfMonth } from '../../platform/time/month.js';
import type { GeoRepository } from '../geo/geo.repository.js';
import type { PremiumService } from '../premium/premium.service.js';
import type { PayoutsService } from '../payouts/payouts.service.js';
import type { CatalogueService } from '../catalogue/catalogue.service.js';
import type { OrderingService } from '../orders/ordering.service.js';
import type { RefundsService } from '../orders/refunds.service.js';
import type { UnappliedPaymentsService } from '../orders/unapplied-payments.service.js';
import type { SellerService } from '../seller/seller.service.js';
import type { SupportService } from '../support/support.service.js';
import type { AdminRepository } from './admin.repository.js';
import type { AuditRepository } from './audit.repository.js';
import { logIdentityAccessFirst } from './identity-access-log.js';
import { renderOrderGstRegisterCsv, renderSummaryCsv } from './revenue-sheets.csv.js';
import type { RevenueSheetsRepository } from './revenue-sheets.repository.js';
import type { BillingService } from '../billing/billing.service.js';

type Catalogue = Pick<
  CatalogueService,
  | 'allCategories'
  | 'brands'
  | 'mergeBrands'
  | 'products'
  | 'productGroups'
  | 'saveBrand'
  | 'saveCategory'
  | 'subcategories'
  | 'saveSubcategory'
  | 'subcategorySuggestions'
  | 'decideSubcategorySuggestions'
  | 'saveProduct'
  | 'saveProductGroup'
  | 'productGroupSuggestions'
  | 'dismissProductGroupSuggestion'
  | 'setGst'
>;

type Payouts = Pick<PayoutsService, 'balances' | 'due' | 'record' | 'setHoldDays' | 'settings'> &
  Partial<Pick<PayoutsService, 'history'>>;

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

type Identity = Pick<IdentityService, 'requireAdmin' | 'requireRecentStaffRole' | 'requireVerifier'> &
  Partial<
    Pick<
      IdentityService,
      | 'requireStaffRole'
      | 'requireAnyStaff'
      | 'isProtectedHeadAdminPhone'
      | 'isReviewerPhone'
      | 'headAdminPhones'
    >
  >;

function refuseReviewerAccount(identity: Identity, phone: string) {
  if (identity.isReviewerPhone?.(phone)) {
    throw new ConflictError(
      'REVIEWER_ACCOUNT',
      'This number signs in with the app store review code, so it cannot hold a staff or driver role.',
    );
  }
}

function requireRoles(
  identity: Identity,
  token: string | undefined,
  roles: readonly StaffRole[],
) {
  if (identity.requireStaffRole) return identity.requireStaffRole(token, roles);
  return identity.requireAdmin(token);
}

/** An optional query value that must be one of a fixed list; anything else is a bad request, not a silent no-filter. */
function readOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  name: string,
): T | undefined {
  if (value === undefined || value === '') return undefined;
  const match = allowed.find((candidate) => candidate === value);
  if (!match) throw new BadRequestError('INVALID_QUERY', `${name} is not one of ${allowed.join(', ')}`);
  return match;
}

function requireAnyConsoleStaff(identity: Identity, token: string | undefined) {
  if (identity.requireAnyStaff) return identity.requireAnyStaff(token);
  return identity.requireAdmin(token);
}

/** A search comes as a query string, or as a body so that what was typed stays out of the address. */
function searchInput(request: Request): Record<string, unknown> {
  return request.method === 'POST' ? (request.body ?? {}) : request.query;
}

/** Admin-gated server-side. Hiding the tab only ever hid the tab. */
export function createAdminRouter(
  repository: AdminRepository,
  identity: Identity,
  audit: Pick<AuditRepository, 'list' | 'record'> & Partial<Pick<AuditRepository, 'recordBefore'>>,
  geo: Geo,
  premium: Pick<PremiumService, 'getForAdmin' | 'save'>,
  seller: Pick<
    SellerService,
    | 'documentsForReview'
    | 'listForReview'
    | 'listSellers'
    | 'readDocumentForReview'
    | 'review'
    | 'setCommission'
  > &
    Partial<Pick<SellerService, 'setStatus'>>,
  support: Pick<SupportService, 'listForReview' | 'respond'>,
  catalogue: Catalogue,
  payouts: Payouts,
  refunds: Pick<RefundsService, 'refund'>,
  /** Optional so existing route tests build the router unchanged. Absent, these routes answer 404. */
  unapplied?: Pick<UnappliedPaymentsService, 'list' | 'refund' | 'resolve'>,
  /** Optional so existing route tests build the router unchanged. Absent, revenue-sheet routes answer 404. */
  revenueSheets?: Pick<RevenueSheetsRepository, 'getSheet' | 'getOrderGstRegister'>,
  /** Optional so existing route tests build the router unchanged. Absent, the memberships route answers 404. */
  billing?: Pick<BillingService, 'listForAdmin'>,
  /** Optional so existing route tests build the router unchanged. Absent, the ordering routes answer 404. */
  ordering?: Pick<OrderingService, 'getForAdmin' | 'save'>,
): Router {
  const router = Router();

  router.get('/overview', async (request, response) => {
    const viewer = await requireAnyConsoleStaff(identity, readSessionToken(request));
    const overview = await repository.getOverview();
    if (hasAnyStaffRole(viewer.staffRoles, ['finance'])) {
      response.status(200).json(overview);
      return;
    }

    const { revenuePaise, refundedPaise, netRevenuePaise, outstandingCommissionPoints, ...counts } =
      overview;
    response.status(200).json(counts);
  });

  router.get('/kyc-queue', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['verifier']);

    response.status(200).json(await repository.listPendingKyc());
  });

  const listAudit: RequestHandler = async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['head_admin']);
    const input = searchInput(request);

    const action = typeof input.action === 'string' && input.action.trim() ? input.action.trim() : undefined;
    const actor = typeof input.actor === 'string' && input.actor.trim() ? input.actor.trim() : undefined;
    const from = typeof input.from === 'string' && !Number.isNaN(Date.parse(input.from)) ? new Date(input.from) : undefined;
    const to = typeof input.to === 'string' && !Number.isNaN(Date.parse(input.to)) ? new Date(input.to) : undefined;
    const limit = wholeParam(input, 'limit', 100, 1, 200);
    const offset = wholeParam(input, 'offset', 0, 0, 10_000);

    const hasFilters = action !== undefined || actor !== undefined || from !== undefined || to !== undefined || offset > 0 || input.limit !== undefined;
    response
      .status(200)
      .json(hasFilters ? await audit.list({ action, actor, from, to, limit, offset }) : await audit.list());
  };
  router.get('/audit-log', listAudit);
  router.post('/audit-log/search', listAudit);

  router.get('/delivery-areas', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);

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
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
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
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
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

  router.get('/support-tickets', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['support']);

    response.status(200).json(await support.listForReview());
  });

  router.post('/support-tickets/:id/respond', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['support']);
    const body = (request.body ?? {}) as Record<string, unknown>;

    const saved = await support.respond({
      id: request.params.id,
      status: body.status,
      note: body.note,
      adminUserId: admin.id,
    });

    await audit.record({
      actorUserId: admin.id,
      action: `support_ticket.${saved.status}`,
      subjectType: 'support_ticket',
      subjectId: saved.ticketCode,
      detail: { note: saved.responseNote },
    });

    response.status(200).json(saved);
  });

  router.get('/seller-applications', async (request, response) => {
    await identity.requireVerifier(readSessionToken(request));

    response.status(200).json(await seller.listForReview());
  });

  router.get('/seller-applications/:id/documents', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    await logIdentityAccessFirst(audit, {
      action: 'kyc.documents_listed',
      actorUserId: admin.id,
      subjectType: 'seller_application',
      subjectId: request.params.id,
    });

    response.status(200).json(await seller.documentsForReview(request.params.id));
  });

  /**
   * The bytes of one document, for a reviewer.
   *
   * Identity documents (a PAN card; older applications may hold an Aadhaar
   * card), so behind the admin guard, and logged before anything is read: the
   * privacy policy promises every access is recorded. The agent documents
   * route (agent-applications.routes.ts) does the same. The applicant cannot
   * reach either: they know what they uploaded.
   *
   * `nosniff` matters more here than anywhere: without it a browser may work
   * out its own type from the bytes and ignore the storage allowlist entirely.
   * `no-store` because a shared cache holding somebody's PAN card is a copy
   * nobody decided to keep.
   */
  router.get('/seller-applications/documents/:documentId/file', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    await logIdentityAccessFirst(audit, {
      action: 'kyc.document_viewed',
      actorUserId: admin.id,
      subjectType: 'seller_application_document',
      subjectId: request.params.documentId,
    });

    const file = await seller.readDocumentForReview(request.params.documentId);

    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Length', String(file.sizeBytes));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Disposition', inlineDisposition(file.originalName));

    await sendStream(file.stream, response);
  });

  /**
   * The product list, which the platform owns.
   *
   * Every write is audit-logged: these rows decide what every seller can sell
   * and what tax every customer is charged.
   */
  router.get('/categories', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops', 'finance']);

    response.status(200).json(await catalogue.allCategories());
  });

  router.post('/categories', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const saved = await catalogue.saveCategory(request.body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.category_saved',
      subjectType: 'category',
      subjectId: saved.slug,
      detail: { name: saved.name, isActive: saved.isActive },
    });

    response.status(200).json(saved);
  });

  // Products the sub-category script placed, for the catalogue team to check.
  router.get('/subcategory-suggestions', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);

    response.status(200).json(await catalogue.subcategorySuggestions(request.query));
  });

  router.post('/subcategory-suggestions/decide', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const result = await catalogue.decideSubcategorySuggestions(request.body, admin.id);
    const body = (request.body ?? {}) as { decision?: unknown; ids?: unknown };

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.subcategory_suggestions_decided',
      subjectType: 'category',
      subjectId: 'subcategory_suggestions',
      detail: { decision: body.decision, decided: result.decided, ids: body.ids },
    });

    response.status(200).json(result);
  });

  router.get('/subcategories', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops', 'finance']);

    response.status(200).json(await catalogue.subcategories());
  });

  router.post('/subcategories', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const saved = await catalogue.saveSubcategory(request.body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.subcategory_saved',
      subjectType: 'category',
      subjectId: saved.slug,
      detail: { categorySlug: saved.categorySlug, name: saved.name, isActive: saved.isActive },
    });

    response.status(200).json(saved);
  });

  /**
   * How long a seller's money is held after delivery, and what is owed.
   *
   * The client had not decided between two and three days, so it is a setting
   * rather than a constant — otherwise the whole of hold-and-release waits on
   * one answer, and no seller can ever be paid.
   */
  router.get('/payouts/settings', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['finance']);

    response.status(200).json(await payouts.settings());
  });

  router.post('/payouts/settings', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);
    const saved = await payouts.setHoldDays(request.body, admin.id);

    await audit.record({
      actorUserId: admin.id,
      action: 'payouts.hold_days_set',
      subjectType: 'settings',
      subjectId: 'payouts',
      // Recorded because it decides when every future seller gets paid, and
      // "why did this one release on the fifth" needs an answer later.
      detail: { holdDays: saved.holdDays },
    });

    response.status(200).json(saved);
  });

  router.get('/payouts/balances', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['finance']);

    response.status(200).json(await payouts.balances());
  });

  router.get('/payouts/due', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['finance']);

    response.status(200).json(await payouts.due(request.query as Record<string, unknown>));
  });

  router.get('/payouts/history', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['finance']);
    const page = payouts.history
      ? await payouts.history(request.query as Record<string, unknown>)
      : { items: [], total: 0, page: 1, limit: 25 };

    response.status(200).json(page);
  });

  /**
   * Records a bank transfer to a seller against the orders it paid for. Until
   * this existed nothing did, so the due list never shrank and the same order
   * could be paid twice.
   */
  router.post('/payouts', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['finance']);
    const { replayed, batch } = await payouts.record(request.body, admin.id);

    // A replay wrote nothing, so there is nothing new to record.
    if (!replayed) {
      await audit.record({
        actorUserId: admin.id,
        action: 'payouts.recorded',
        subjectType: 'seller',
        subjectId: batch.sellerId,
        detail: {
          payoutId: batch.payoutId,
          amountPaise: batch.amountPaise,
          reference: (request.body as { reference?: unknown }).reference,
          paidOrderCodes: batch.paidOrderCodes,
          nettedOrderCodes: batch.nettedOrderCodes,
        },
      });
    }

    response.status(replayed ? 200 : 201).json(batch);
  });

  router.get('/brands', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops', 'finance']);

    response.status(200).json(await catalogue.brands());
  });

  router.post('/brands', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const saved = await catalogue.saveBrand(request.body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.brand_saved',
      subjectType: 'brand',
      subjectId: saved?.slug ?? 'unknown',
      detail: { name: saved?.name, isActive: saved?.isActive },
    });

    response.status(200).json(saved);
  });

  /**
   * Folds one brand into another and removes the duplicate.
   *
   * Audited with both slugs and the count: "sixteen products moved from
   * jsw_steel to jsw" is the only way to answer, months later, why a brand page
   * that used to exist does not.
   */
  router.post('/brands/merge', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const body = (request.body ?? {}) as Record<string, unknown>;
    const result = await catalogue.mergeBrands(body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.brands_merged',
      subjectType: 'brand',
      subjectId: String(body.into ?? 'unknown'),
      detail: { from: body.from, into: body.into, moved: result.moved },
    });

    response.status(200).json(result);
  });

  router.get('/products', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops', 'finance']);

    response.status(200).json(await catalogue.products(request.query));
  });

  /**
   * One GST rate across many products.
   *
   * Audited like every other admin write, and with the scope in the record:
   * "someone set 28%" is not enough to answer "on what?" three months later,
   * when the question is why an invoice charged what it did.
   */
  router.post('/products/gst', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const body = (request.body ?? {}) as Record<string, unknown>;
    const result = await catalogue.setGst(body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.gst_bulk_set',
      subjectType: 'product',
      subjectId: typeof body.category === 'string' && body.category !== '' ? body.category : 'selection',
      detail: { gstRateBp: body.gstRateBp, updated: result.updated },
    });

    response.status(200).json(result);
  });

  router.post('/products', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const saved = await catalogue.saveProduct(request.body);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.product_saved',
      subjectType: 'product',
      subjectId: saved.skuCode,
      // The GST rate is here because it decides what every customer is
      // charged, and a change to it should be answerable for later.
      detail: { name: saved.name, gstRateBp: saved.gstRateBp, isActive: saved.isActive },
    });

    response.status(200).json(saved);
  });

  router.get('/product-groups', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);

    response.status(200).json(await catalogue.productGroups(request.query));
  });

  router.post('/product-groups', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    const saved = await catalogue.saveProductGroup(request.body, admin.id);
    const suggestionId = (request.body as { suggestionId?: unknown } | undefined)?.suggestionId;

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.product_group_saved',
      subjectType: 'product',
      subjectId: saved.id,
      detail: {
        name: saved.name,
        optionNames: saved.optionNames,
        options: saved.options.map((option) => option.skuCode),
        ...(typeof suggestionId === 'string' ? { fromSuggestion: suggestionId } : {}),
      },
    });

    response.status(200).json(saved);
  });

  // Products with options the suggestion script found, for the team to check.
  router.get('/product-group-suggestions', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);

    response.status(200).json(await catalogue.productGroupSuggestions());
  });

  router.post('/product-group-suggestions/:suggestionId/dismiss', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), ['catalogue_ops']);
    await catalogue.dismissProductGroupSuggestion(request.params.suggestionId, admin.id);

    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.product_group_suggestion_dismissed',
      subjectType: 'product',
      subjectId: request.params.suggestionId,
      detail: {},
    });

    response.status(204).end();
  });

  router.get('/sellers', async (request, response) => {
    const viewer = await requireRoles(identity, readSessionToken(request), ['finance', 'moderator', 'catalogue_ops']);

    // The phone goes only to those who may look it up in Users already, which finance may not.
    const withOwnerPhone = hasAnyStaffRole(viewer.staffRoles, ['moderator', 'catalogue_ops']);
    response.status(200).json(await seller.listSellers({ withOwnerPhone }));
  });

  /**
   * What the platform keeps from one seller. Strictly Head Admin only.
   */
  router.patch('/sellers/:sellerId/commission', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);
    // Checked before the audit entry, so a mistyped rate is not logged as a change.
    const parsed = zSetSellerCommissionBody.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_COMMISSION',
        'A commission is between 0 and 10000 basis points — 250 is 2.5%.',
      );
    }

    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: 'seller.commission_set',
      subjectType: 'seller',
      subjectId: request.params.sellerId,
      detail: { commissionBp: parsed.data.commissionBp },
    });

    const saved = await seller.setCommission(request.params.sellerId, parsed.data);

    response.status(200).json(saved);
  });

  /** Suspends or reactivates a seller from trading. */
  router.patch('/sellers/:sellerId/status', async (request, response) => {
    const admin = await requireRoles(identity, readSessionToken(request), [
      'moderator',
      'catalogue_ops',
    ]);
    const parsed = zSetSellerStatusRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Send status (active or suspended) and a reason of 3–500 characters.',
      );
    }
    if (!seller.setStatus) {
      throw new NotFoundError('NOT_SUPPORTED', 'Seller suspension is not configured.');
    }
    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: parsed.data.status === 'suspended' ? 'seller.suspended' : 'seller.reactivated',
      subjectType: 'seller',
      subjectId: request.params.sellerId,
      detail: { reason: parsed.data.reason },
    });

    const saved = await seller.setStatus(request.params.sellerId, parsed.data);

    response.status(200).json(saved);
  });

  router.post('/seller-applications/:id/review', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;

    const reviewed = await seller.review({
      id: request.params.id,
      decision: body.decision,
      feedback: body.feedback,
      adminUserId: admin.id,
      reviewerStaffRoles: admin.staffRoles,
    });

    await audit.record({
      actorUserId: admin.id,
      action: `seller_application.${reviewed.status}`,
      subjectType: 'seller_application',
      subjectId: reviewed.referenceNumber,
      detail: {
        businessName: reviewed.businessName,
        feedback: reviewed.reviewerFeedback,
      },
    });

    response.status(200).json({
      id: reviewed.id,
      referenceNumber: reviewed.referenceNumber,
      status: reviewed.status,
      reviewerFeedback: reviewed.reviewerFeedback,
    });
  });

  const listListings: RequestHandler = async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['moderator', 'support']);
    const { rows, hasMore } = await repository.searchListings(readListingSearch(searchInput(request)));

    response.status(200).json({
      items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      hasMore,
    });
  };
  router.get('/listings', listListings);
  router.post('/listings/search', listListings);

  /** Paid orders not yet delivered, or refunded while out (`?view=returns`). */
  router.get('/deliveries', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['catalogue_ops', 'support']);
    const { items, hasMore } = await repository.deliveriesForAdmin(readDeliveriesQuery(request.query));

    response.status(200).json({
      items: items.map((row) => ({
        ...row,
        paidAt: row.paidAt?.toISOString() ?? null,
        dispatchedAt: row.dispatchedAt?.toISOString() ?? null,
      })),
      hasMore,
    });
  });

  const listUsers: RequestHandler = async (request, response) => {
    await requireRoles(identity, readSessionToken(request), [
      'moderator',
      'support',
      'catalogue_ops',
    ]);

    const { q, role, status } = searchInput(request);
    const rows = await repository.listUsers({
      query: typeof q === 'string' ? q : undefined,
      role: typeof role === 'string' ? role : undefined,
      status: typeof status === 'string' ? status : undefined,
      headAdminPhones: identity.headAdminPhones,
    });

    response.status(200).json(
      rows.map((row) => {
        const roles = effectiveStaffRoles({
          phone: row.phone,
          role: row.role,
          staffRoles: row.staffRoles,
        });
        const isProtected = Boolean(identity.isProtectedHeadAdminPhone?.(row.phone));
        return {
          id: row.id,
          phone: row.phone,
          fullName: row.fullName,
          role: row.role,
          city: row.city,
          isOnboarded: row.isOnboarded,
          disabledAt: row.disabledAt?.toISOString() ?? null,
          isDeleted: row.phone === erasedPhone(row.id),
          blockedAt: row.blockedAt?.toISOString() ?? null,
          blockedReason: row.blockedReason ?? null,
          createdAt: row.createdAt.toISOString(),
          listingCount: row.listingCount,
          providerCount: row.providerCount,
          orderCount: row.orderCount,
          staffRoles: isProtected && !roles.includes('head_admin') ? ['head_admin', ...roles] : roles,
          isProtectedHeadAdmin: isProtected,
        };
      }),
    );
  };
  router.get('/users', listUsers);
  router.post('/users/search', listUsers);

  /**
   * Disabling an account ends it immediately: sign-in refuses it and every
   * request on an existing session refuses it too. Strictly Head Admin only,
   * and no Head Admin account can ever be disabled. An account its owner deleted
   * stays deleted: its details are gone, so there is nobody to restore.
   * Disabling needs a reason, kept in the audit entry; the account is not shown it.
   */
  router.post('/users/:userId/disabled', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);
    const { userId } = request.params;
    const body = (request.body ?? {}) as Record<string, unknown>;

    if (typeof body.isDisabled !== 'boolean') {
      throw new BadRequestError('INVALID_STATE', 'Say whether the account should be disabled.');
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (body.isDisabled && (reason.length < 3 || reason.length > 500)) {
      throw new BadRequestError(
        'REASON_REQUIRED',
        'Give a reason of 3 to 500 characters for disabling this account.',
      );
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    if (!body.isDisabled && target.phone === erasedPhone(target.id)) {
      throw new ConflictError(
        'ACCOUNT_DELETED',
        'The owner deleted this account, so it cannot be restored. They can sign up again with their number.',
      );
    }

    if (body.isDisabled && target.id === admin.id) {
      throw new ConflictError('CANNOT_DISABLE_SELF', 'You cannot disable your own account.');
    }

    const targetRoles = effectiveStaffRoles({
      phone: target.phone,
      role: target.role,
      staffRoles: target.staffRoles,
    });
    if (
      body.isDisabled &&
      (targetRoles.includes('head_admin') || identity.isProtectedHeadAdminPhone?.(target.phone))
    ) {
      throw new ConflictError(
        'HEAD_ADMIN_PROTECTED',
        'A Head Admin account cannot be disabled.',
      );
    }

    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: body.isDisabled ? 'user.disabled' : 'user.restored',
      subjectType: 'user',
      subjectId: userId,
      detail: { role: target.role, ...(body.isDisabled ? { reason } : {}) },
    });

    const saved = await repository.setUserDisabled(target.id, body.isDisabled ? new Date() : null);
    if (saved === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    response.status(200).json({ id: saved.id, disabledAt: saved.disabledAt?.toISOString() ?? null });
  });

  /**
   * Marketplace block / unblock: allowed for Moderator, Support, and Head Admin.
   * Stops posting, contact reveals, orders, and withdrawals while letting the
   * user sign in to view past invoices and reach support. Cannot target staff.
   */
  router.post('/users/:userId/blocked', async (request, response) => {
    const actor = await requireRoles(identity, readSessionToken(request), ['moderator', 'support']);
    const { userId } = request.params;
    const parsed = zSetUserBlockedRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_STATE',
        'Say whether the account should be blocked, with a reason (3–500 characters) when blocking.',
      );
    }

    const reason = parsed.data.reason?.trim() ?? '';
    if (parsed.data.isBlocked && (reason.length < 3 || reason.length > 500)) {
      throw new BadRequestError(
        'REASON_REQUIRED',
        'Give a reason of 3 to 500 characters for blocking this account.',
      );
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    const targetRoles = effectiveStaffRoles({
      phone: target.phone,
      role: target.role,
      staffRoles: target.staffRoles,
    });
    if (
      parsed.data.isBlocked &&
      (targetRoles.length > 0 || identity.isProtectedHeadAdminPhone?.(target.phone))
    ) {
      throw new ConflictError(
        'CANNOT_BLOCK_STAFF',
        'Staff accounts cannot be blocked here. Escalate to Head Admin.',
      );
    }

    await logIdentityAccessFirst(audit, {
      actorUserId: actor.id,
      action: parsed.data.isBlocked ? 'user.blocked' : 'user.unblocked',
      subjectType: 'user',
      subjectId: userId,
      detail: { reason: parsed.data.isBlocked ? reason : null },
    });

    const saved = await repository.setUserBlocked(
      userId,
      parsed.data.isBlocked ? new Date() : null,
      parsed.data.isBlocked ? reason : null,
      parsed.data.isBlocked ? actor.id : null,
    );
    if (saved === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    response.status(200).json({
      id: saved.id,
      blockedAt: saved.blockedAt?.toISOString() ?? null,
      blockedReason: saved.blockedReason,
    });
  });

  /** Grants or revokes multi-level console staff roles. Strictly Head Admin only. */
  router.put('/users/:userId/staff-roles', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);
    const { userId } = request.params;
    const parsed = zSetStaffRolesRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError('INVALID_STAFF_ROLES', 'Send a valid list of staff roles.');
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    const nextRoles = [...new Set(parsed.data.staffRoles)].sort();
    if (nextRoles.length > 0) refuseReviewerAccount(identity, target.phone);
    if (target.id === admin.id && !nextRoles.includes('head_admin')) {
      throw new ConflictError(
        'CANNOT_CHANGE_OWN_ROLE',
        'You cannot remove Head Admin from your own account.',
      );
    }
    if (identity.isProtectedHeadAdminPhone?.(target.phone) && !nextRoles.includes('head_admin')) {
      throw new ConflictError(
        'HEAD_ADMIN_PROTECTED',
        'This Head Admin account is protected and cannot be demoted.',
      );
    }

    const previousRoles = effectiveStaffRoles({
      phone: target.phone,
      role: target.role,
      staffRoles: target.staffRoles,
    });
    if (
      previousRoles.includes('head_admin') &&
      !nextRoles.includes('head_admin') &&
      // With no owners configured nobody could ever be removed, so any head admin may.
      (identity.headAdminPhones?.length ?? 0) > 0 &&
      !identity.isProtectedHeadAdminPhone?.(admin.phone)
    ) {
      throw new ConflictError(
        'HEAD_ADMIN_PROTECTED',
        'Only an owner of this platform can remove Head Admin from another account.',
      );
    }

    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: 'user.staff_roles_changed',
      subjectType: 'user',
      subjectId: userId,
      detail: { before: previousRoles, after: nextRoles },
    });

    // An owner's head_admin comes from HEAD_ADMIN_PHONES alone. Stored, as a row
    // or as users.role = 'admin', it would outlive the number being unlisted.
    const storedRoles = identity.isProtectedHeadAdminPhone?.(target.phone)
      ? nextRoles.filter((role) => role !== 'head_admin')
      : nextRoles;
    const saved = await repository.setStaffRoles(userId, storedRoles, admin.id);
    response.status(200).json({ ...saved, staffRoles: nextRoles });
  });

  /** Grants or revokes the field delivery `driver` role. Head Admin or Catalogue/Delivery Ops. */
  router.post('/users/:userId/driver', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['catalogue_ops']);
    const { userId } = request.params;
    const { driver } = (request.body ?? {}) as Record<string, unknown>;

    if (typeof driver !== 'boolean') {
      throw new BadRequestError('INVALID_STATE', 'Say whether this account should be a driver.');
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');
    if (target.role !== 'buyer' && target.role !== 'driver') {
      throw new ConflictError(
        'ROLE_NOT_CHANGEABLE',
        'Only a buyer can be made a driver, or go back to being one.',
      );
    }
    if (driver) refuseReviewerAccount(identity, target.phone);

    const saved = await repository.setDriver(userId, driver);
    if (saved === null) {
      throw new ConflictError(
        'ROLE_NOT_CHANGEABLE',
        'Only a buyer can be made a driver, or go back to being one.',
      );
    }

    await audit.record({
      actorUserId: admin.id,
      action: driver ? 'user.driver_granted' : 'user.driver_removed',
      subjectType: 'user',
      subjectId: userId,
    });

    response.status(200).json(saved);
  });

  /**
   * Gives or takes back the verification role, which opens people's identity
   * documents. Only ever between buyer and verifier, so it can neither make nor
   * unmake an admin, and logged before it changes: no record, no change.
   */
  router.post('/users/:userId/role', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);
    const { userId } = request.params;
    const { verifier } = (request.body ?? {}) as Record<string, unknown>;

    if (typeof verifier !== 'boolean') {
      throw new BadRequestError('INVALID_STATE', 'Say whether they should be a verifier.');
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');
    if (target.id === admin.id) {
      throw new ConflictError('CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role.');
    }
    const notChangeable = new ConflictError(
      'ROLE_NOT_CHANGEABLE',
      'Only a buyer can be made a verifier, or go back to being one.',
    );
    if (target.role !== 'buyer' && target.role !== 'verifier') throw notChangeable;
    if (verifier) refuseReviewerAccount(identity, target.phone);

    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: verifier ? 'user.verifier_granted' : 'user.verifier_removed',
      subjectType: 'user',
      subjectId: userId,
    });

    const saved = await repository.setVerifier(userId, verifier);
    if (saved === null) throw notChangeable;

    response.status(200).json(saved);
  });

  router.get('/ledger', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['finance', 'support']);

    response.status(200).json({
      ...(await repository.getLedger(startOfMonth(new Date()))),
      membershipRevenuePaise: 0,
      isMembershipOnSale: (await premium.getForAdmin()).isEnabled,
    });
  });

  router.post('/orders/:orderCode/refunds', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['finance']);
    const { orderCode } = request.params;

    const refund = await refunds.refund(orderCode, request.body, admin.id);

    await audit.record({
      actorUserId: admin.id,
      action: `order.refund.${refund.status}`,
      subjectType: 'order',
      subjectId: orderCode,
      detail: {
        amountPaise: refund.amountPaise,
        reason: refund.reason,
        refundId: refund.refundId,
      },
    });

    response.status(201).json(refund);
  });

  /** Payments Cashfree took that no order could take, still to refund. */
  router.get('/unapplied-payments', async (request, response, next) => {
    await requireRoles(identity, readSessionToken(request), ['finance']);
    if (!unapplied) return next();
    response.status(200).json({ items: await unapplied.list() });
  });

  router.post('/unapplied-payments/:id/refund', async (request, response, next) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['finance']);
    if (!unapplied) return next();

    const payment = await unapplied.refund(request.params.id, admin.id);
    await audit.record({
      actorUserId: admin.id,
      action: `unapplied_payment.refund.${payment.status}`,
      subjectType: 'unapplied_payment',
      subjectId: payment.id,
      detail: {
        amountPaise: payment.amountPaise,
        orderCode: payment.orderCode,
        reason: payment.reason,
        refundAttempts: payment.refundAttempts,
        refundFailure: payment.refundFailure,
      },
    });
    response.status(200).json(payment);
  });

  router.post('/unapplied-payments/:id/resolve', async (request, response, next) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['finance']);
    if (!unapplied) return next();

    const payment = await unapplied.resolve(request.params.id, request.body, admin.id);
    await audit.record({
      actorUserId: admin.id,
      action: 'unapplied_payment.resolve',
      subjectType: 'unapplied_payment',
      subjectId: payment.id,
      detail: {
        amountPaise: payment.amountPaise,
        orderCode: payment.orderCode,
        reason: payment.reason,
        note: typeof (request.body as { note?: unknown })?.note === 'string' ? (request.body as { note: string }).note.trim() : null,
      },
    });
    response.status(200).json(payment);
  });

  router.get('/premium', async (request, response) => {
    await requireRoles(identity, readSessionToken(request), ['head_admin']);

    response.status(200).json(await premium.getForAdmin());
  });

  router.put('/premium', async (request, response) => {
    const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);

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

  if (ordering) {
    router.get('/ordering', async (request, response) => {
      await requireRoles(identity, readSessionToken(request), ['head_admin']);

      response.status(200).json(await ordering.getForAdmin());
    });

    /** Opens or closes the materials checkout for every buyer. */
    router.put('/ordering', async (request, response) => {
      const admin = await identity.requireRecentStaffRole(readSessionToken(request), ['head_admin']);

      const before = await ordering.getForAdmin();
      const after = await ordering.save(request.body, admin.id);

      await audit.record({
        actorUserId: admin.id,
        action: 'ordering.settings.changed',
        subjectType: 'ordering_settings',
        subjectId: 'global',
        detail: { before, after },
      });

      response.status(200).json(after);
    });
  }

  if (billing) {
    /** Who holds a membership and from which store. Support looks one up when a member writes in. */
    const listMemberships: RequestHandler = async (request, response) => {
      await requireRoles(identity, readSessionToken(request), ['support']);
      const { gateway, plan, status, q } = searchInput(request);

      const list = await billing.listForAdmin({
        gateway: readOneOf(gateway, zAdminMembership.shape.gateway.options, 'gateway'),
        plan: readOneOf(plan, zAdminMembership.shape.plan.options, 'plan'),
        status: readOneOf(status, zAdminMembership.shape.status.options, 'status'),
        query: typeof q === 'string' && q.trim() ? q.trim().slice(0, 80) : undefined,
      });

      response.status(200).json({
        counts: list.counts,
        rows: list.rows.map((row) => ({
          id: row.id,
          userId: row.userId,
          fullName: row.fullName,
          phone: row.phone,
          plan: row.plan,
          gateway: row.gateway,
          status: row.status,
          isEntitled: row.isEntitled,
          pricePaise: Number(row.pricePaise),
          currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? null,
          cancelRequestedAt: row.cancelRequestedAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
      });
    };
    router.get('/memberships', listMemberships);
    router.post('/memberships/search', listMemberships);
  }

  if (revenueSheets) {
    router.get('/revenue-sheets', async (request, response) => {
      await requireRoles(identity, readSessionToken(request), ['finance']);
      const query = readRevenueSheetQuery(request.query as Record<string, unknown>);
      response.status(200).json(await revenueSheets.getSheet(query));
    });

    router.get('/revenue-sheets/export.csv', async (request, response) => {
      const admin = await requireRoles(identity, readSessionToken(request), ['finance']);
      const rawKind = request.query.kind ?? 'summary';
      if (rawKind !== 'summary' && rawKind !== 'orders') {
        throw new BadRequestError('INVALID_QUERY', 'kind must be summary or orders');
      }
      const query = readRevenueSheetQuery(
        request.query as Record<string, unknown>,
        rawKind === 'orders' ? 366 : SUMMARY_MAX_DAYS,
      );

      let csv: string;
      let filename: string;
      if (rawKind === 'summary') {
        const sheet = await revenueSheets.getSheet(query);
        csv = renderSummaryCsv(sheet);
        filename = `buynbuild-revenue-${query.granularity}-${query.from}-to-${query.to}.csv`;
      } else {
        const rows = await revenueSheets.getOrderGstRegister({ from: query.from, to: query.to });
        csv = renderOrderGstRegisterCsv(rows);
        filename = `buynbuild-order-gst-register-${query.from}-to-${query.to}.csv`;
      }

      await audit.record({
        actorUserId: admin.id,
        action: 'revenue_sheet.exported',
        subjectType: 'revenue_sheet',
        subjectId: `${rawKind}:${query.granularity}:${query.from}:${query.to}`,
        detail: { kind: rawKind, ...query },
      });

      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      response.setHeader('Cache-Control', 'private, no-store');
      response.status(200).send(csv);
    });
  }

  return router;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const SUMMARY_MAX_DAYS = 1096;
const DAY_MS = 86_400_000;

/** A real calendar date: 2026-02-30 matches the pattern but does not survive the round trip. */
function isRealYmd(ymd: string): boolean {
  if (!YMD_RE.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toISOString().slice(0, 10) === ymd;
}

function istTodayYmd(): string {
  // Format current instant in Asia/Kolkata as YYYY-MM-DD (sv-SE locale produces ISO date)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function readRevenueSheetQuery(
  query: Record<string, unknown>,
  maxDays = SUMMARY_MAX_DAYS,
): {
  granularity: RevenueGranularity;
  fiscalMode: FiscalMode;
  from: string;
  to: string;
} {
  const rawGranularity = query.granularity ?? 'monthly';
  if (
    rawGranularity !== 'daily' &&
    rawGranularity !== 'weekly' &&
    rawGranularity !== 'monthly' &&
    rawGranularity !== 'yearly'
  ) {
    throw new BadRequestError('INVALID_QUERY', 'granularity must be daily, weekly, monthly, or yearly');
  }

  const rawFiscal = query.fiscalMode ?? 'indian_fy';
  if (rawFiscal !== 'calendar' && rawFiscal !== 'indian_fy') {
    throw new BadRequestError('INVALID_QUERY', 'fiscalMode must be calendar or indian_fy');
  }

  const today = istTodayYmd();
  const defaultFrom =
    rawGranularity === 'daily'
      ? addDaysYmd(today, -29)
      : rawGranularity === 'weekly'
        ? addDaysYmd(today, -83)
        : rawGranularity === 'monthly'
          ? `${today.slice(0, 4)}-01-01`
          : `${Number(today.slice(0, 4)) - 2}-04-01`;

  const from = typeof query.from === 'string' && query.from.trim() ? query.from.trim() : defaultFrom;
  const to = typeof query.to === 'string' && query.to.trim() ? query.to.trim() : today;

  if (!isRealYmd(from) || !isRealYmd(to)) {
    throw new BadRequestError('INVALID_QUERY', 'from and to must be YYYY-MM-DD dates');
  }
  if (from > to) {
    throw new BadRequestError('INVALID_QUERY', 'from date must not be after to date');
  }
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS + 1 > maxDays) {
    throw new BadRequestError('INVALID_QUERY', `date range must not be longer than ${maxDays} days`);
  }

  return { granularity: rawGranularity, fiscalMode: rawFiscal, from, to };
}

const SEARCH_TEXT_MAX = 100;

/** A whole-number query parameter within bounds, or the fallback when absent. */
function wholeParam(query: Record<string, unknown>, name: string, fallback: number, min: number, max: number) {
  const value = query[name];
  if (value === undefined) return fallback;
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(parsed >= min && parsed <= max)) {
    throw new BadRequestError('INVALID_QUERY', `${name} must be a whole number from ${min} to ${max}`);
  }
  return parsed;
}

/** The Deliveries list's query string: which view, and a page of at most 50. */
function readDeliveriesQuery(query: Record<string, unknown>) {
  const view = query.view ?? 'open';
  if (view !== 'open' && view !== 'returns') {
    throw new BadRequestError('INVALID_QUERY', 'view must be open or returns');
  }
  return {
    view: view as 'open' | 'returns',
    limit: wholeParam(query, 'limit', 25, 1, 50),
    offset: wholeParam(query, 'offset', 0, 0, 10_000),
  };
}

/** The listing search's query string, checked; blank filters are no filter. */
function readListingSearch(query: Record<string, unknown>) {
  const text = (name: string) => {
    const value = query[name];
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || value.trim().length > SEARCH_TEXT_MAX) {
      throw new BadRequestError('INVALID_QUERY', `${name} must be text of at most ${SEARCH_TEXT_MAX} characters`);
    }
    return value.trim() || undefined;
  };
  const whole = (name: string, fallback: number, min: number, max: number) =>
    wholeParam(query, name, fallback, min, max);

  const statusText = text('status');
  const status = statusText === undefined ? undefined : zAdminListing.shape.status.safeParse(statusText);
  if (status && !status.success) {
    throw new BadRequestError('INVALID_QUERY', 'status is not a listing status');
  }

  return {
    query: text('q'),
    status: status?.data,
    city: text('city'),
    limit: whole('limit', 25, 1, 100),
    offset: whole('offset', 0, 0, 10_000),
  };
}
