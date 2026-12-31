import { randomUUID, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import type { HealthResponse } from '@buybuild/contracts/types';
import express, { type Express, type Request, type Router } from 'express';
import type { Logger } from 'pino';

import { createBlockedWriteGuard } from './modules/identity/blocked-write-guard.js';
import type { IdentityService } from './modules/identity/identity.service.js';
import { NotFoundError, ServiceUnavailableError } from './platform/http/app-error.js';
import { requireCurrentApp } from './platform/http/app-version.js';
import { compressForApp } from './platform/http/compress-for-app.js';
import { ipLimit } from './platform/http/ip-limit.js';
import { RecentRequests } from './platform/observability/recent-requests.js';
import { shareOf } from './platform/runtime/workers.js';
import { PAYMENT_WEBHOOK_PATH } from './modules/orders/orders.routes.js';
import { createErrorHandler } from './platform/http/error.middleware.js';

const MAX_REQUEST_ID_LENGTH = 128;

/** The same value the website sends (apps/web/src/entry.server.tsx). Not sent in development, which is http. */
const HTTPS_ONLY = 'max-age=31536000; includeSubDomains; preload';

/**
 * The pattern that answered (`/v1/orders/:orderCode`), so error rate and
 * latency can be grouped per route, not per order code. None for a 404.
 *
 * Built from the path rather than `request.baseUrl`: Express resets that when
 * an error leaves the router, and the error responses are the ones that
 * matter. The pattern's own segments are the tail of the path, so the rest of
 * the path is the router's prefix. No route here uses wildcards or optional
 * segments, which would break that.
 */
export function matchedRoute(request: Request): string | undefined {
  const pattern: unknown = request.route?.path;
  if (typeof pattern !== 'string') return undefined;

  const pathSegments = request.originalUrl.split('?')[0]!.split('/').filter(Boolean);
  const patternSegments = pattern.split('/').filter(Boolean);
  const prefix = pathSegments.slice(0, pathSegments.length - patternSegments.length);
  return `/${[...prefix, ...patternSegments].join('/')}`;
}

const MINUTE_MS = 60_000;

/** Answered 503 on purpose, with nothing broken: something is not switched on, or one person sends too many files. */
const REFUSED_ON_PURPOSE = new Set<unknown>([
  'ORDERING_CLOSED',
  'UPLOADS_BUSY',
  'WEBHOOK_NOT_CONFIGURED',
]);

const RECENT_PROBLEMS = {
  ERRORS_HIGH: 'Too many requests have failed in the last five minutes.',
  SLOW: 'Too many reads have been slow to answer in the last five minutes.',
};

/** Per address per replica. Reads are cached and cheap; one address can be a whole carrier's customers. */
const PRODUCT_SHEET_PATHS = new Set(['/v1/admin/products/details', '/v1/admin/products/import']);
/** Staff searches that are sent as a POST. They only read, and are counted as reads. */
const SEARCH_AS_POST = /^\/admin\/(users|listings|memberships|audit-log)\/search\/?$/i;
const READS_PER_MINUTE = 1500;
/** Posting, ordering, editing: what abuse costs. */
const WRITES_PER_MINUTE = 300;
/**
 * One signed-in account, from any address. The most one person does in a minute
 * is about 75: a listing with 30 photos and 10 floor plans, and a video and a
 * voice-over sent in pieces. This is twice that.
 */
const ACCOUNT_WRITES_PER_MINUTE = 150;
/**
 * Codes sent or exchanged. A mobile carrier puts many customers behind one
 * address and each sign-in spends two calls, so this leaves room for about 80
 * people. What protects one number is the per-number limits in IdentityService.
 */
const SIGN_INS_PER_15_MINUTES = 160;
// Each limit is counted in memory per process. With several processes on a
// replica (WEB_CONCURRENCY) each takes its share, so a replica's total never grows.
// The account limit is the exception: one upload's pieces can all reach one
// process, so each process allows the whole of it.

/** Shorter than this and a key could be guessed, which is the same as public. */
const MIN_LOAD_TEST_KEY_LENGTH = 32;

/**
 * Lets a load test past the per-IP read limit, which would otherwise refuse a
 * single test machine after 300 requests a minute and measure nothing else.
 *
 * Only while LOAD_TEST_KEY is set on the server, so it is off unless somebody
 * turns it on for a test and off again after. Never applied to sign-in.
 */
function loadTestBypass(logger: Logger): ((request: Request) => boolean) | undefined {
  const key = process.env.LOAD_TEST_KEY?.trim() ?? '';
  if (key === '') return undefined;
  if (key.length < MIN_LOAD_TEST_KEY_LENGTH) {
    logger.warn('LOAD_TEST_KEY is too short to be secret; the rate limit bypass is off');
    return undefined;
  }

  logger.warn('LOAD_TEST_KEY is set: requests carrying it skip the per-IP read limit');
  const expected = Buffer.from(key);
  return (request) => {
    const sent = Buffer.from(request.get('x-load-test-key') ?? '');
    return sent.length === expected.length && timingSafeEqual(sent, expected);
  };
}

/**
 * Per-IP ceilings. The per-number OTP lock in IdentityService stops one phone
 * being flooded; these stop one machine spraying many numbers, or scraping.
 * In-memory, so each replica counts on its own — swap in a Redis store if
 * the counts ever need to be shared.
 */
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
  projectsRouter?: Router,
  blocksRouter?: Router,
  adsRouter?: Router,
  notificationsRouter?: Router,
  checkDatabase?: () => Promise<void>,
  identity?: Pick<IdentityService, 'requireUser' | 'requireNotBlocked'>,
): Express {
  const app = express();

  app.disable('x-powered-by');

  // Railway's health check (.railway/railway.ts). Registered before everything
  // that can fail, and it asks nothing of Postgres: Railway keeps calling it
  // after a deploy is live and restarts a copy that keeps failing, and a restart
  // cures neither a database fault nor a busy pool. A deploy is still gated on
  // the database, because main.ts does not listen until Postgres has answered.
  app.get('/live', (_request, response) => {
    const body: HealthResponse = { status: 'ok' };

    response.status(200).json(body);
  });

  const recent = new RecentRequests();
  const isProduction = process.env.NODE_ENV === 'production';

  app.use((request, response, next) => {
    const suppliedRequestId = request.get('x-request-id')?.trim();
    const requestId =
      suppliedRequestId && suppliedRequestId.length <= MAX_REQUEST_ID_LENGTH
        ? suppliedRequestId
        : randomUUID();
    const startedAt = performance.now();
    let answeredMs = 0;
    // Left out of the counts: the monitor's own calls, and the 503s it is
    // given, would otherwise keep the alarm on. Routes ignore case, so this does.
    const isHealthCheck = /^\/health(\/|$)/i.test(request.path);

    response.setHeader('x-request-id', requestId);
    response.setHeader('x-content-type-options', 'nosniff');
    if (isProduction) response.setHeader('strict-transport-security', HTTPS_ONLY);
    // Time spent in this process, so a client can tell it apart from the network.
    const writeHead = response.writeHead;
    response.writeHead = ((...args: Parameters<typeof writeHead>) => {
      answeredMs = performance.now() - startedAt;
      if (!response.headersSent) {
        response.setHeader('server-timing', `app;dur=${answeredMs.toFixed(1)}`);
      }
      return writeHead.apply(response, args);
    }) as typeof writeHead;
    // 'close' and not 'finish', which does not come when the caller gave up
    // before the answer. That is no failure, but the wait may have been slow.
    response.once('close', () => {
      const { statusCode } = response;
      const { headers, method } = request;
      // An address that does not exist says nothing about the ones that do.
      const isNowhere = !request.route && statusCode < 500;
      // No page or app of ours sends a read with a body, and its time is the sender's.
      const isOddRead =
        method === 'GET' &&
        (Number(headers['content-length']) > 0 || 'transfer-encoding' in headers);
      const isExpected = REFUSED_ON_PURPOSE.has(response.locals.errorCode);
      if (isHealthCheck || isNowhere || isOddRead || isExpected) return;
      const durationMs = response.headersSent ? answeredMs : performance.now() - startedAt;
      recent.record({ method, statusCode, durationMs });
    });
    response.once('finish', () => {
      logger.info(
        {
          durationMs: Number((performance.now() - startedAt).toFixed(2)),
          method: request.method,
          path: request.path,
          route: matchedRoute(request),
          requestId,
          statusCode: response.statusCode,
        },
        'request completed',
      );
    });

    next();
  });

  // For the smoke test and the uptime check: is the site able to serve, database
  // included. Railway restarts on /live above, never on this.
  app.get('/health', async (_request, response) => {
    if (checkDatabase) {
      try {
        await checkDatabase();
      } catch (error) {
        throw new ServiceUnavailableError('DATABASE_UNAVAILABLE', undefined, { cause: error });
      }
    }

    const body: HealthResponse = { status: 'ok' };

    response.status(200).json(body);
  });

  // For an outside uptime monitor: red while requests have been failing or slow.
  app.get('/health/recent', (_request, response) => {
    const problem = recent.problem();
    if (problem) throw new ServiceUnavailableError(problem, RECENT_PROBLEMS[problem]);

    const body: HealthResponse = { status: 'ok' };

    response.status(200).json(body);
  });

  app.use('/v1', compressForApp, requireCurrentApp(logger));

  // Cashfree signs the exact bytes of its webhook, so that one route reads its
  // body raw (orders.routes.ts) and the JSON parser leaves it alone.
  //
  // Everything else fits in 128kb: a shop saving prices for all 500 products it
  // may pick (about 52kb), a full project description in an Indian script at
  // three bytes a letter, Apple's notifications with their certificates.
  const parseJson = express.json({ limit: '128kb' });
  // The product sheets are sent up to a hundred rows at a time.
  const parseDetailsSheet = express.json({ limit: '512kb' });
  // With or without a trailing slash: Express routes both to the webhook, and a
  // URL registered with one must not have its body parsed out from under it.
  app.use((request, response, next) =>
    request.path.replace(/\/$/, '') === PAYMENT_WEBHOOK_PATH
      ? next()
      : PRODUCT_SHEET_PATHS.has(request.path)
        ? parseDetailsSheet(request, response, next)
        : parseJson(request, response, next),
  );

  // Reads and writes are counted apart. Indian mobile carriers put many
  // customers behind one address, so a read limit sized for one person refuses
  // a whole neighbourhood browsing at once; reads are cheap and mostly served
  // from cache. Writes stay tight: they are what spam and scraping cost.
  const bypass = loadTestBypass(logger);
  const isRead = (request: Request) =>
    request.method === 'GET' ||
    request.method === 'HEAD' ||
    (request.method === 'POST' && SEARCH_AS_POST.test(request.path));
  app.use(
    '/v1',
    ipLimit(
      MINUTE_MS,
      shareOf(READS_PER_MINUTE),
      'RATE_LIMITED',
      (request) => !isRead(request) || (bypass?.(request) ?? false),
    ),
  );
  app.use(
    '/v1',
    ipLimit(
      MINUTE_MS,
      shareOf(WRITES_PER_MINUTE),
      'RATE_LIMITED',
      (request) => isRead(request) || (bypass?.(request) ?? false),
    ),
  );
  // Only the calls that send a code or exchange one: /me is read on every page.
  app.use(
    ['/v1/auth/otp', '/v1/auth/msg91', '/v1/auth/me/delete', '/v1/auth/me/phone'],
    ipLimit(15 * MINUTE_MS, shareOf(SIGN_INS_PER_15_MINUTES), 'SIGN_IN_RATE_LIMITED'),
  );
  // Saving a payout account spends a code too. Reading it is not limited here.
  app.use(
    '/v1/referral/me/payout-account',
    ipLimit(
      15 * MINUTE_MS,
      shareOf(SIGN_INS_PER_15_MINUTES),
      'SIGN_IN_RATE_LIMITED',
      (request) => request.method !== 'PUT',
    ),
  );

  // Once, ahead of every router, so no write route can forget it. The limit
  // counts the account the guard found, so what the guard lets past unasked
  // (reads, exempt routes, no session) is not counted.
  if (identity) {
    app.use(
      '/v1',
      createBlockedWriteGuard(identity),
      ipLimit(
        MINUTE_MS,
        ACCOUNT_WRITES_PER_MINUTE,
        'RATE_LIMITED',
        (_request, response) => response.locals.accountId === undefined,
        {
          key: (_request, response) => String(response.locals.accountId),
          detail: 'You are doing this too fast. Wait a minute and try again.',
        },
      ),
    );
  }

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
  if (projectsRouter) {
    app.use('/v1/projects', projectsRouter);
  }

  if (blocksRouter) app.use('/v1/blocks', blocksRouter);
  if (adsRouter) app.use('/v1/ads', adsRouter);
  if (notificationsRouter) app.use('/v1/notifications', notificationsRouter);

  app.use((request, _response, next) => {
    next(
      new NotFoundError('ROUTE_NOT_FOUND', `No route matches ${request.method} ${request.path}`),
    );
  });

  app.use(createErrorHandler(logger));

  return app;
}
