import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import type { HealthResponse } from '@buybuild/contracts/types';
import express, { type Express, type Router } from 'express';
import type { Logger } from 'pino';

import { NotFoundError } from './platform/http/app-error.js';
import { createErrorHandler } from './platform/http/error.middleware.js';

const MAX_REQUEST_ID_LENGTH = 128;

export function createApp(
  logger: Logger,
  identityRouter?: Router,
  referralRouter?: Router,
  estateRouter?: Router,
  ordersRouter?: Router,
  geoRouter?: Router,
  tradesRouter?: Router,
  observabilityRouter?: Router,
  adminRouter?: Router,
  premiumRouter?: Router,
  revealsRouter?: Router,
  sellerRouter?: Router,
  supportRouter?: Router,
  deliveryRouter?: Router,
  agentApplicationsRouter?: Router,
  servicesRouter?: Router,
): Express {
  const app = express();

  app.disable('x-powered-by');

  app.use((request, response, next) => {
    const suppliedRequestId = request.get('x-request-id')?.trim();
    const requestId =
      suppliedRequestId && suppliedRequestId.length <= MAX_REQUEST_ID_LENGTH
        ? suppliedRequestId
        : randomUUID();
    const startedAt = performance.now();

    response.setHeader('x-request-id', requestId);
    response.once('finish', () => {
      logger.info(
        {
          durationMs: Number((performance.now() - startedAt).toFixed(2)),
          method: request.method,
          path: request.path,
          requestId,
          statusCode: response.statusCode,
        },
        'request completed',
      );
    });

    next();
  });

  app.get('/health', (_request, response) => {
    const body: HealthResponse = { status: 'ok' };

    response.status(200).json(body);
  });

  app.use(express.json({ limit: '16kb' }));

  if (identityRouter) {
    app.use('/v1/auth', identityRouter);
  }

  if (referralRouter) {
    app.use('/v1/referral', referralRouter);
  }

  if (estateRouter) {
    app.use('/v1/listings', estateRouter);
  }

  // Mounted at /v1 rather than a single prefix: this router serves both the
  // public catalogue and a customer's orders, and those read better as
  // /v1/catalogue/skus and /v1/orders than nested under one of them.
  if (ordersRouter) {
    app.use('/v1', ordersRouter);
  }

  if (geoRouter) {
    app.use('/v1/geo', geoRouter);
  }

  if (tradesRouter) {
    app.use('/v1/providers', tradesRouter);
  }

  if (observabilityRouter) {
    app.use('/v1', observabilityRouter);
  }

  if (adminRouter) {
    app.use('/v1/admin', adminRouter);
  }

  if (premiumRouter) {
    app.use('/v1/premium', premiumRouter);
  }

  if (revealsRouter) {
    app.use('/v1/contact-reveals', revealsRouter);
  }

  if (deliveryRouter) {
    app.use('/v1/delivery', deliveryRouter);
  }

  if (sellerRouter) {
    app.use('/v1/seller', sellerRouter);
  }

  if (supportRouter) {
    app.use('/v1/support', supportRouter);
  }

  if (agentApplicationsRouter) {
    app.use('/v1/agent-applications', agentApplicationsRouter);
  }

  if (servicesRouter) app.use('/v1/services', servicesRouter);

  app.use((request, _response, next) => {
    next(
      new NotFoundError('ROUTE_NOT_FOUND', `No route matches ${request.method} ${request.path}`),
    );
  });

  app.use(createErrorHandler(logger));

  return app;
}
