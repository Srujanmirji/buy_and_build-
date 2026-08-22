import {
  zCompleteOnboardingRequest,
  zRequestOtpRequest,
  zUpdateProfileRequest,
  zVerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from './identity.service.js';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, readSessionToken } from './session-cookie.js';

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

    /**
     * A browser never sees the token; an app is given nothing else.
     *
     * The HttpOnly cookie is what keeps a script that has gained a foothold on
     * the site from reading the session and using it somewhere else. A native
     * app has no such protection to lose and no reliable cookie jar across
     * restarts, so it receives the token and stores it in the Keychain.
     *
     * The two are exclusive on purpose. Setting a cookie *and* returning the
     * token would hand every browser a readable copy of the thing the cookie
     * exists to hide.
     */
    if (parsed.data.client === 'native') {
      response.status(200).json({ ...result.response, sessionToken: result.sessionToken });
      return;
    }

    const cookie: CookieOptions = { ...SESSION_COOKIE_OPTIONS };

    if (parsed.data.rememberMe) {
      cookie.expires = result.expiresAt;
    }

    response
      .cookie(SESSION_COOKIE, result.sessionToken, cookie)
      .status(200)
      .json({ ...result.response, sessionToken: null });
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
    await service.logout(readSessionToken(request));

    // Cleared with the same attributes it was set with — a __Host- cookie is
    // only removed by a Set-Cookie matching its path and security flags, so
    // getting these wrong leaves the browser still holding the old one.
    response
      .clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS)
      .status(204)
      .end();
  });

  router.get('/me', async (request, response) => {
    response.status(200).json(await service.getProfile(readSessionToken(request)));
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
        await service.updateProfile(readSessionToken(request), parsed.data),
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
      readSessionToken(request),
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
