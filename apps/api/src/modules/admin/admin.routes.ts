import { zAdminListing } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { inlineDisposition } from '../../platform/http/content-disposition.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { startOfMonth } from '../../platform/time/month.js';
import type { GeoRepository } from '../geo/geo.repository.js';
import type { PremiumService } from '../premium/premium.service.js';
import type { PayoutsService } from '../payouts/payouts.service.js';
import type { CatalogueService } from '../catalogue/catalogue.service.js';
import type { RefundsService } from '../orders/refunds.service.js';
import type { UnappliedPaymentsService } from '../orders/unapplied-payments.service.js';
import type { SellerService } from '../seller/seller.service.js';
import type { SupportService } from '../support/support.service.js';
import type { AdminRepository } from './admin.repository.js';
import type { AuditRepository } from './audit.repository.js';
import { logIdentityAccessFirst } from './identity-access-log.js';

type Catalogue = Pick<
  CatalogueService,
  | 'allCategories'
  | 'brands'
  | 'mergeBrands'
  | 'products'
  | 'productGroups'
  | 'saveBrand'
  | 'saveCategory'
  | 'saveProduct'
  | 'saveProductGroup'
  | 'productGroupSuggestions'
  | 'dismissProductGroupSuggestion'
  | 'setGst'
>;

type Payouts = Pick<PayoutsService, 'balances' | 'due' | 'record' | 'setHoldDays' | 'settings'>;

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

type Identity = Pick<IdentityService, 'requireAdmin' | 'requireVerifier'>;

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
  >,
  support: Pick<SupportService, 'listForReview' | 'respond'>,
  catalogue: Catalogue,
  payouts: Payouts,
  refunds: Pick<RefundsService, 'refund'>,
  /** Optional so existing route tests build the router unchanged. Absent, these routes answer 404. */
  unapplied?: Pick<UnappliedPaymentsService, 'list' | 'refund' | 'resolve'>,
): Router {
  const router = Router();

  router.get('/overview', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await repository.getOverview());
  });

  router.get('/kyc-queue', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await repository.listPendingKyc());
  });

  router.get('/audit-log', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await audit.list());
  });

  router.get('/delivery-areas', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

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
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await support.listForReview());
  });

  router.post('/support-tickets/:id/respond', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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

    file.stream.pipe(response);
  });

  /**
   * The product list, which the platform owns.
   *
   * Every write is audit-logged: these rows decide what every seller can sell
   * and what tax every customer is charged.
   */
  router.get('/categories', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await catalogue.allCategories());
  });

  router.post('/categories', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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

  /**
   * How long a seller's money is held after delivery, and what is owed.
   *
   * The client had not decided between two and three days, so it is a setting
   * rather than a constant — otherwise the whole of hold-and-release waits on
   * one answer, and no seller can ever be paid.
   */
  router.get('/payouts/settings', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await payouts.settings());
  });

  router.post('/payouts/settings', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await payouts.balances());
  });

  router.get('/payouts/due', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await payouts.due(request.query as Record<string, unknown>));
  });

  /**
   * Records a bank transfer to a seller against the orders it paid for. Until
   * this existed nothing did, so the due list never shrank and the same order
   * could be paid twice.
   */
  router.post('/payouts', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await catalogue.brands());
  });

  router.post('/brands', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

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
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await catalogue.productGroups(request.query));
  });

  router.post('/product-groups', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await catalogue.productGroupSuggestions());
  });

  router.post('/product-group-suggestions/:suggestionId/dismiss', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await seller.listSellers());
  });

  /**
   * What the platform keeps from one seller.
   *
   * Approval creates the seller and this names the rate afterwards, so nothing
   * is sold at a number nobody agreed to — the order service refuses a seller
   * whose rate is unset rather than defaulting to one. Recorded in the audit
   * log because it decides money.
   */
  router.patch('/sellers/:sellerId/commission', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
    const saved = await seller.setCommission(request.params.sellerId, request.body);

    await audit.record({
      actorUserId: admin.id,
      action: 'seller.commission_set',
      subjectType: 'seller',
      subjectId: saved.id,
      detail: { businessName: saved.businessName, commissionBp: saved.commissionBp },
    });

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
      reviewerRole: admin.role,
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

  router.get('/listings', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));
    const { rows, hasMore } = await repository.searchListings(readListingSearch(request.query));

    response.status(200).json({
      items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      hasMore,
    });
  });

  /** Paid orders not yet delivered, or refunded while out (`?view=returns`). */
  router.get('/deliveries', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));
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

  router.get('/users', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    const rows = await repository.listUsers({
      query: typeof request.query.q === 'string' ? request.query.q : undefined,
      role: typeof request.query.role === 'string' ? request.query.role : undefined,
    });

    response.status(200).json(
      rows.map((row) => ({
        id: row.id,
        phone: row.phone,
        fullName: row.fullName,
        role: row.role,
        city: row.city,
        isOnboarded: row.isOnboarded,
        disabledAt: row.disabledAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        listingCount: row.listingCount,
        providerCount: row.providerCount,
        orderCount: row.orderCount,
      })),
    );
  });

  /**
   * Disabling an account ends it immediately: sign-in refuses it and every
   * request on an existing session refuses it too, so there is no window where
   * a disabled account keeps working until its cookie expires.
   */
  router.post('/users/:userId/disabled', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
    const { userId } = request.params;
    const body = (request.body ?? {}) as Record<string, unknown>;

    if (typeof body.isDisabled !== 'boolean') {
      throw new BadRequestError('INVALID_STATE', 'Say whether the account should be disabled.');
    }

    const target = await repository.findUser(userId);
    if (target === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    // Locking yourself out of the console you are standing in.
    //
    // This is the whole guard. A "last active admin" check would never fire:
    // reaching this route means the caller is an active admin, and disabling
    // yourself is refused here, so any other admin target leaves at least two.
    if (body.isDisabled && target.id === admin.id) {
      throw new ConflictError('CANNOT_DISABLE_SELF', 'You cannot disable your own account.');
    }

    const saved = await repository.setUserDisabled(userId, body.isDisabled ? new Date() : null);
    if (saved === null) throw new NotFoundError('USER_NOT_FOUND', 'No such account.');

    await audit.record({
      actorUserId: admin.id,
      action: body.isDisabled ? 'user.disabled' : 'user.restored',
      subjectType: 'user',
      subjectId: userId,
      detail: { phone: target.phone, role: target.role },
    });

    response.status(200).json({ id: saved.id, disabledAt: saved.disabledAt?.toISOString() ?? null });
  });

  /**
   * Gives or takes back the verification role, which opens people's identity
   * documents. Only ever between buyer and verifier, so it can neither make nor
   * unmake an admin, and logged before it changes: no record, no change.
   */
  router.post('/users/:userId/role', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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

    await logIdentityAccessFirst(audit, {
      actorUserId: admin.id,
      action: verifier ? 'user.verifier_granted' : 'user.verifier_removed',
      subjectType: 'user',
      subjectId: userId,
      detail: { phone: target.phone },
    });

    const saved = await repository.setVerifier(userId, verifier);
    if (saved === null) throw notChangeable;

    response.status(200).json(saved);
  });

  router.get('/ledger', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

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

  router.post('/orders/:orderCode/refunds', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));
    if (!unapplied) return next();
    response.status(200).json({ items: await unapplied.list() });
  });

  router.post('/unapplied-payments/:id/refund', async (request, response, next) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
        // Cashfree's words when it refused this attempt: the row's own copy is
        // overwritten by the next one.
        refundFailure: payment.refundFailure,
      },
    });
    response.status(200).json(payment);
  });

  router.post('/unapplied-payments/:id/resolve', async (request, response, next) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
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
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await premium.getForAdmin());
  });

  router.put('/premium', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));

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
