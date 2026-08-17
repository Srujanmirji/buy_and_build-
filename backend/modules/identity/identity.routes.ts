import {
  zCompleteOnboardingRequest,
  zVerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from './identity.service.js';

const SESSION_COOKIE = '__Host-bnb_session';

type Service = Pick<IdentityService, 'completeOnboarding' | 'verifyMsg91AndCreateSession'>;

/**
 * Reads one cookie out of the request header.
 *
 * Hand-rolled rather than pulling in cookie-parser: this is the only cookie the
 * API reads, and a dependency that parses a header we already have is not worth
 * the supply-chain surface.
 */
function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }

  return undefined;
}

export function createIdentityRouter(service: Service): Router {
  const router = Router();

  router.post('/msg91/verify', async (request, response) => {
    const parsed = zVerifyMsg91AccessTokenRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body must contain a valid MSG91 access token',
      );
    }

    const result = await service.verifyMsg91AndCreateSession({
      accessToken: parsed.data.accessToken,
      ipAddress: request.ip,
      rememberMe: parsed.data.rememberMe,
      userAgent: request.get('user-agent'),
    });

    const cookie: CookieOptions = {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: true,
    };

    if (parsed.data.rememberMe) {
      cookie.expires = result.expiresAt;
    }

    response.cookie(SESSION_COOKIE, result.sessionToken, cookie).status(200).json(result.response);
  });

  router.post('/onboarding', async (request, response) => {
    const parsed = zCompleteOnboardingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body must contain the buyer onboarding answers',
      );
    }

    const result = await service.completeOnboarding(
      readCookie(request.get('cookie'), SESSION_COOKIE),
      {
        buyerRole: parsed.data.buyerRole,
        city: parsed.data.city,
        deliverySpeed: parsed.data.deliverySpeed ?? 'standard',
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        gstin: parsed.data.gstin,
        interestedCategories: parsed.data.interestedCategories ?? [],
        whatsappNotifications: parsed.data.whatsappNotifications ?? true,
        pincode: parsed.data.pincode,
      },
    );

    response.status(200).json(result);
  });

  return router;
}
