import { zClientErrorReport } from '@buybuild/contracts/schemas';
import { Router } from 'express';
import type { Logger } from 'pino';

import { maskPersonal } from './crash-logging.js';

const COMMIT_ID = /^[0-9a-f]{7,40}$/;

/**
 * Crashes that happened in someone's browser.
 *
 * `ErrorBoundary` had a TODO where error reporting should be, which meant a
 * production failure was invisible unless a user thought to mention it. This
 * is not Sentry — it is the seam Sentry would plug into, using the logger and
 * the log drain that already exist.
 */
export function createObservabilityRouter(logger: Logger): Router {
  const router = Router();

  router.post('/client-errors', (request, response) => {
    const parsed = zClientErrorReport.safeParse(request.body);

    // A malformed report is still a signal that something is wrong out there,
    // and arguing with a crashing browser about its JSON helps nobody.
    if (!parsed.success) {
      logger.warn({ requestId: response.locals.requestId }, 'unreadable client error report');
    } else {
      // The website names its build here; only a commit id is written down.
      const webVersion = request.get('x-web-version');
      logger.error(
        {
          ...(webVersion && COMMIT_ID.test(webVersion) ? { webVersion } : {}),
          clientError: maskPersonal(parsed.data),
          requestId: response.locals.requestId,
          userAgent: maskPersonal(request.get('user-agent')),
        },
        'client crash',
      );
    }

    // Always 204. Reporting a crash must never cause one, and telling a caller
    // whether their report was accepted only invites them to retry.
    response.status(204).end();
  });

  return router;
}
