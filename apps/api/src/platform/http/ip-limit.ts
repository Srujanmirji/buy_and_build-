import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { TooManyRequestsError } from './app-error.js';
import { clientIp } from './client-ip.js';

/** A per-visitor limit, keyed on the visitor's address rather than the proxy's. */
export function ipLimit(
  windowMs: number,
  limit: number,
  code: string,
  skip?: (request: Request) => boolean,
) {
  return rateLimit({
    windowMs,
    limit,
    ...(skip ? { skip } : {}),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // ipKeyGenerator folds an IPv6 address to its /56, so one household cannot
    // walk its own address block to get a fresh bucket per request.
    keyGenerator: (request) => ipKeyGenerator(clientIp(request)),
    // We key on X-Real-IP, so the library's check of how X-Forwarded-For and
    // `trust proxy` line up does not apply.
    validate: { xForwardedForHeader: false },
    handler: (_request, _response, next, options) => {
      next(
        new TooManyRequestsError(
          code,
          'Too many requests from this network. Try again shortly.',
          Math.ceil(options.windowMs / 1000),
        ),
      );
    },
  });
}
