import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';

import { TooManyRequestsError } from './app-error.js';
import { clientIpKey } from './client-ip.js';

/** Who a limit counts, and what it tells them. */
type Counted = { key: (request: Request, response: Response) => string; detail: string };

/** The visitor's address rather than the proxy's. */
const BY_ADDRESS: Counted = {
  key: clientIpKey,
  detail: 'Too many requests from this network. Try again shortly.',
};

/** A limit counted per visitor address, unless told to count something else. */
export function ipLimit(
  windowMs: number,
  limit: number,
  code: string,
  skip?: (request: Request, response: Response) => boolean,
  counted: Counted = BY_ADDRESS,
) {
  return rateLimit({
    windowMs,
    limit,
    ...(skip ? { skip } : {}),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: counted.key,
    // We key on X-Real-IP, so the library's check of how X-Forwarded-For and
    // `trust proxy` line up does not apply.
    validate: { xForwardedForHeader: false },
    handler: (_request, _response, next, options) => {
      next(new TooManyRequestsError(code, counted.detail, Math.ceil(options.windowMs / 1000)));
    },
  });
}
