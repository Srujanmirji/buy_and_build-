import type { RequestHandler } from 'express';

import { UnauthorizedError } from '../../platform/http/app-error.js';
import type { IdentityService } from './identity.service.js';
import { readSessionToken } from './session-cookie.js';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * What a blocked account may still do, as `METHOD /path` under /v1: manage
 * their own account and safety, get help, and see through what was already
 * paid for. Case-insensitive, as Express's routing is.
 */
const EXEMPT: readonly RegExp[] = [
  // Not the number change: that moves the account, so a block covers it.
  /^\S+ \/(auth(?!\/me\/phone)|support|notifications|blocks)(\/|$)/i,
  // Admin routes check the staff role themselves.
  /^\S+ \/((listings|referral|projects|agent-applications|services|ads)\/)?admin(\/|$)/i,
  /^POST \/(catalogue|catalogue\/sellers|providers|listings\/requirements|listings\/requirement-responses|contact-reveals\/received)\/admin\/reports\/resolve\/?$/i,
  /^POST \/premium\/notice\/ack\/?$/i,
  // Stopping a monthly charge is never withheld from a blocked account.
  /^POST \/membership\/cancel\/?$/i,
  /^POST \/payments\/cashfree\/webhook\/?$/i,
  /^POST \/payments\/google-play\/webhook\/?$/i,
  /^POST \/payments\/apple\/webhook\/?$/i,
  /^POST \/orders\/payment\/confirm\/?$/i,
  /^POST \/orders\/[^/]+\/cancel\/?$/i,
  /^POST \/ads\/[^/]+\/impressions\/?$/i,
  /^(PUT|DELETE) \/listings\/shortlist\/[^/]+\/?$/i,
  /^POST \/listings\/saved-searches\/?$/i,
  /^DELETE \/listings\/saved-searches\/[^/]+\/?$/i,
  /^POST \/client-errors\/?$/i,
];

/**
 * Refuses a blocked account every write that is not exempt, in front of all
 * the routers, so a new route is covered without anyone remembering to check.
 * No session, or one that no longer works, is left to the route's own auth.
 * An account let through is noted on `response.locals.accountId`, for its own
 * write limit in app.ts.
 */
export function createBlockedWriteGuard(
  identity: Pick<IdentityService, 'requireUser' | 'requireNotBlocked'>,
): RequestHandler {
  return async (request, response, next) => {
    const route = `${request.method} ${request.path}`;
    const token = readSessionToken(request);
    if (!token || !WRITES.has(request.method) || EXEMPT.some((pattern) => pattern.test(route))) {
      next();
      return;
    }

    try {
      const user = await identity.requireUser(token);
      identity.requireNotBlocked(user);
      response.locals.accountId = user.id;
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) {
        next(error);
        return;
      }
    }
    next();
  };
}
