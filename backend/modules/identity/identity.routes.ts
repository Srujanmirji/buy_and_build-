import {
  zCompleteOnboardingRequest,
  zRequestOtpRequest,
  zUpdateProfileRequest,
  zVerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from './identity.service.js';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, readSessionCookie } from './session-cookie.js';

type Service = Pick<
  IdentityService,
  | 'completeOnboarding'
  | 'getProfile'
  | 'requestOtp'
  | 'logout'
  | 'updateProfile'
  | 'verifyMsg91AndCreateSession'
>;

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

    const cookie: CookieOptions = { ...SESSION_COOKIE_OPTIONS };

    if (parsed.data.rememberMe) {
      cookie.expires = result.expiresAt;
    }

    response.cookie(SESSION_COOKIE, result.sessionToken, cookie).status(200).json(result.response);
  });

  router.post('/otp/request', async (request, response) => {
    const parsed = zRequestOtpRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send a phone number');
    }

    // A locked number is a 200 with allowed:false. The caller asked whether it
    // may send a code; "no, for another 47 minutes" is an answer, not a fault.
    response.status(200).json(await service.requestOtp(parsed.data.phone));
  });

  router.post('/logout', async (request, response) => {
    await service.logout(readSessionCookie(request.get('cookie')));

    // Cleared with the same attributes it was set with — a __Host- cookie is
    // only removed by a Set-Cookie matching its path and security flags, so
    // getting these wrong leaves the browser still holding the old one.
    response
      .clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS)
      .status(204)
      .end();
  });

  router.get('/me', async (request, response) => {
    response.status(200).json(await service.getProfile(readSessionCookie(request.get('cookie'))));
  });

  router.patch('/me', async (request, response) => {
    const parsed = zUpdateProfileRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Send at least one valid profile field to change',
      );
    }

    response
      .status(200)
      .json(
        await service.updateProfile(readSessionCookie(request.get('cookie')), parsed.data),
      );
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
