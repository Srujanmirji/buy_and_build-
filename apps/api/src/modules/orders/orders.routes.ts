import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../identity/staff-roles.js';
import {
  zConfirmPaymentRequest,
  zOrderQuoteRequest,
  zPlaceOrderRequest,
} from '@buybuild/contracts/schemas';
import express, { type RequestHandler, Router } from 'express';

import { BadRequestError, ServiceUnavailableError } from '../../platform/http/app-error.js';
import {
  isValidWebhookSignature,
  readCashfreeConfig,
  refundUpdateIn,
  successfulPaymentIn,
} from '../payments/cashfree.js';
import { subscriptionIdIn } from '../payments/cashfree-subscriptions.js';
import type { BillingService } from '../billing/billing.service.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { CatalogueService } from '../catalogue/catalogue.service.js';
import { orderingClosed, type OrderingService } from './ordering.service.js';
import type { OrdersService } from './orders.service.js';
import type { RefundsService } from './refunds.service.js';

type Orders = Pick<
  OrdersService,
  | 'catalogue'
  | 'catalogueFacets'
  | 'cancel'
  | 'confirmPayment'
  | 'findMine'
  | 'findPlaced'
  | 'listMine'
  | 'place'
  | 'quote'
  | 'recordWebhookPayment'
  | 'sitemap'
  | 'startPayment'
>;

/**
 * Where Cashfree posts payment events. The app-wide JSON parser skips it
 * (app.ts): the signature covers the exact bytes sent, so they are read raw.
 */
export const PAYMENT_WEBHOOK_PATH = '/v1/payments/cashfree/webhook';
type Identity = Pick<IdentityService, 'requireUser'>;

/**
 * Online ordering opens on the server, not only on the website.
 *
 * The website offers no checkout until then, but hiding a button stops nobody
 * calling the API, and with live Cashfree keys an order placed that way takes
 * real money for a delivery nobody is ready to make. Admins get through, to
 * make the first small real payment before launch. Cancelling, the webhook,
 * refunds and the reconciler are never closed: money already taken still has
 * to be accounted for.
 */
async function isOrderingOpenTo(ordering: Ordering, staffRoles: readonly StaffRole[]): Promise<boolean> {
  return hasAnyStaffRole(staffRoles, []) || (await ordering.isOpen());
}
/** A head admin may order before ordering opens, but only on a recent sign-in: say how to get one. */
const STAFF_HINT = ' Head admins testing an order: sign out and sign in again, then retry.';
type Catalogue = Pick<CatalogueService, 'categories'>;
type Ordering = Pick<OrderingService, 'isOpen'>;

export function createOrdersRouter(
  orders: Orders,
  identity: Identity,
  catalogue: Catalogue,
  ordering: Ordering,
  // Public, the same for every viewer, keyed by URL: safe to cache. A price
  // edit reaches the shelf within the TTL; checkout always prices from the DB.
  publicReadCache: RequestHandler = (_request, _response, next) => next(),
  // Categories change when an admin edits them.
  rareReadCache: RequestHandler = (_request, _response, next) => next(),
  // Refund events share the payment webhook: Cashfree signs both the same way.
  refunds?: Pick<RefundsService, 'recordWebhookRefund'>,
  // Membership events arrive on the same signed webhook.
  billing?: Pick<BillingService, 'recordWebhook'>,
): Router {
  const router = Router();

  // Public: the catalogue is what the materials page browses, signed in or not.
  // The body stays a bare array so builds already installed keep working; the
  // total rides in a header for clients that page with limit/offset.
  // Public, like the shelf: what each category and brand would show.
  router.get('/catalogue/facets', publicReadCache, async (request, response) => {
    response.status(200).json(await orders.catalogueFacets(request.query));
  });

  router.get('/catalogue/skus', publicReadCache, async (request, response) => {
    const { items, total, cardTotal } = await orders.catalogue(request.query);

    response
      .status(200)
      .setHeader('X-Total-Count', String(total))
      .setHeader('X-Card-Count', String(cardTotal))
      .json(items);
  });

  // For the website's /sitemap.xml: codes and dates, which the shelf shows anyway.
  router.get('/catalogue/sitemap', rareReadCache, async (_request, response) => {
    response.status(200).json(await orders.sitemap());
  });

  // Public for the same reason, and no longer a fixed list — the admin
  // maintains it, so a client renders what it is given.
  router.get('/catalogue/categories', rareReadCache, async (_request, response) => {
    response.status(200).json(await catalogue.categories());
  });

  router.post('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    // One key per checkout attempt, so a retry after a dropped connection gets
    // the order already placed rather than a second one. Optional: older app
    // builds do not send it.
    const idempotencyKey = request.header('idempotency-key');
    if (idempotencyKey !== undefined && !/^[A-Za-z0-9_-]{8,64}$/.test(idempotencyKey)) {
      throw new BadRequestError(
        'INVALID_IDEMPOTENCY_KEY',
        'Idempotency-Key must be 8–64 letters, digits, - or _',
      );
    }

    // Closed stops new orders. One placed just before, whose answer was lost,
    // is still handed back: its buyer is told to ask again with the same key.
    if (!(await isOrderingOpenTo(ordering, user.staffRoles))) {
      const placed = idempotencyKey ? await orders.findPlaced(user.id, idempotencyKey) : null;
      if (!placed) throw orderingClosed(user.isStaffSessionOver ? STAFF_HINT : '');
      response.status(201).json(placed);
      return;
    }

    const parsed = zPlaceOrderRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body is not a valid order — it needs items and a delivery address',
      );
    }

    response.status(201).json(await orders.place(parsed.data, user.id, idempotencyKey));
  });

  // Checkout's price, worked out by the same code that will charge it. Signed
  // in, like placing the order; it stores nothing, so an Idempotency-Key is
  // simply ignored.
  router.post('/orders/quote', async (request, response) => {
    await identity.requireUser(readSessionToken(request));
    const parsed = zOrderQuoteRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body is not a valid quote — it needs items and a delivery pincode',
      );
    }

    response.status(200).json(await orders.quote(parsed.data));
  });

  router.get('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.listMine(user.id));
  });

  router.post('/orders/:orderCode/payment', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const isOpen = await isOrderingOpenTo(ordering, user.staffRoles);

    response.status(200).json(await orders.startPayment(request.params.orderCode, user.id, isOpen));
  });

  router.post('/orders/:orderCode/cancel', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.cancel(request.params.orderCode, user.id));
  });

  // Before /orders/:orderCode, or "payment" is read as an order code.
  router.post('/orders/payment/confirm', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zConfirmPaymentRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'A confirmation needs the order code');
    }

    response.status(200).json(await orders.confirmPayment(parsed.data, user.id));
  });

  /**
   * Cashfree telling us a payment settled — the record the money path trusts,
   * because the browser that paid may never come back to say so.
   *
   * No session: Cashfree is the caller, proved by the signature. Answers 200
   * for anything signed, recorded or not, so Cashfree stops retrying; a
   * failure to record throws, answers 500, and Cashfree tries again.
   */
  router.post(
    PAYMENT_WEBHOOK_PATH.replace('/v1', ''),
    express.raw({ type: 'application/json', limit: '64kb' }),
    async (request, response) => {
      // Cashfree signs webhooks with the client secret; there is no separate one.
      const config = readCashfreeConfig();
      if (!config) {
        throw new ServiceUnavailableError(
          'WEBHOOK_NOT_CONFIGURED',
          'Payment webhooks are not switched on',
        );
      }

      const rawBody = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      const isGenuine = isValidWebhookSignature(config.clientSecret, {
        rawBody,
        signature: request.header('x-webhook-signature') ?? '',
        timestamp: request.header('x-webhook-timestamp') ?? '',
      });
      if (!isGenuine) {
        throw new BadRequestError('INVALID_SIGNATURE', 'Webhook signature does not match');
      }

      // Failed and abandoned payments change nothing here: the order stays
      // pending, and the buyer can try again.
      const event: unknown = JSON.parse(rawBody.toString('utf8'));
      const payment = successfulPaymentIn(event);
      if (payment) await orders.recordWebhookPayment(payment.orderId, payment);
      const refund = refundUpdateIn(event);
      if (refund && refunds) await refunds.recordWebhookRefund(refund);
      // Only names the subscription; billing asks Cashfree what is true of it.
      const subscriptionId = subscriptionIdIn(event);
      if (subscriptionId && billing) await billing.recordWebhook(subscriptionId);

      response.status(200).json({ received: true });
    },
  );

  router.get('/orders/:orderCode', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.findMine(request.params.orderCode, user.id));
  });

  return router;
}
