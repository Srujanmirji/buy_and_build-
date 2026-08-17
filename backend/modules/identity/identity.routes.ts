import {
  zCompleteOnboardingRequest,
  zVerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from './identity.service.js';
import { SESSION_COOKIE, readSessionCookie } from './session-cookie.js';

type Service = Pick<IdentityService, 'completeOnboarding' | 'verifyMsg91AndCreateSession'>;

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
      readSessionCookie(request.get('cookie')),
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
