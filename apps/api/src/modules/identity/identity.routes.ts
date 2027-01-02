import {
  zChangePhoneRequest,
  zConfirmPhoneRequest,
  zCompleteOnboardingRequest,
  zDeleteAccountRequest,
  zRequestOtpRequest,
  zUpdateProfileRequest,
  zVerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import { clientIp, clientIpKey } from '../../platform/http/client-ip.js';
import type { DevicesRepository } from '../notifications/devices.repository.js';
import type { AccountDeletionService } from './account-deletion.service.js';
import type { IdentityService } from './identity.service.js';
import type { PhoneChangeService } from './phone-change.service.js';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, readSessionToken } from './session-cookie.js';

type Service = Pick<
  IdentityService,
  | 'completeOnboarding'
  | 'getProfile'
  | 'getVerification'
  | 'requestOtp'
  | 'sendOtp'
  | 'logout'
  | 'logoutOthers'
  | 'updateProfile'
  | 'verifyMsg91AndCreateSession'
>;

export function createIdentityRouter(
  service: Service,
  deletion?: Pick<AccountDeletionService, 'check' | 'deleteAccount'>,
  phoneChange?: Pick<PhoneChangeService, 'confirmCurrent' | 'requestCode' | 'change'>,
  devices?: Pick<DevicesRepository, 'removeAll'>,
): Router {
  const router = Router();

  router.post('/msg91/verify', async (request, response) => {
    const parsed = zVerifyMsg91AccessTokenRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body must contain a valid MSG91 access token',
      );
    }

    // One or the other: a number and the code texted to it, or an MSG91 access
    // token. Neither is not a request anyone can act on.
    const hasCode = Boolean(parsed.data.phone && parsed.data.code);
    if (!parsed.data.accessToken && !hasCode) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Send an access token, or a phone number and the code that was texted to it',
      );
    }

    const result = await service.verifyMsg91AndCreateSession({
      accessToken: parsed.data.accessToken,
      phone: parsed.data.phone,
      code: parsed.data.code,
      ipAddress: clientIp(request),
      visitor: clientIpKey(request),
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

  /**
   * Texts a code, for the website and the app.
   *
   * Same limit per visitor as /otp/request, and more on what is paid for. All
   * are checked before the send, so a refusal costs nothing in SMS.
   */
  router.post('/otp/send', async (request, response) => {
    const parsed = zRequestOtpRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send a phone number');
    }

    response.status(200).json(await service.sendOtp(parsed.data.phone, clientIpKey(request)));
  });

  router.post('/otp/request', async (request, response) => {
    const parsed = zRequestOtpRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send a phone number');
    }

    // A locked number is a 200 with allowed:false. The caller asked whether it
    // may send a code; "no, for another 47 minutes" is an answer, not a fault.
    response.status(200).json(await service.requestOtp(parsed.data.phone, clientIpKey(request)));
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

  if (devices) {
    router.post('/logout-others', async (request, response) => {
      const userId = await service.logoutOthers(readSessionToken(request));
      // After the sessions: a phone still being registered by one of them checks it again.
      await devices.removeAll(userId);
      response.status(204).end();
    });
  }

  router.get('/verification', async (request, response) => {
    response.status(200).json(await service.getVerification(readSessionToken(request)));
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

  if (phoneChange) {
    router.post('/me/phone/confirm', async (request, response) => {
      const parsed = zConfirmPhoneRequest.safeParse(request.body);
      if (!parsed.success) {
        throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the code texted to your current number');
      }

      await phoneChange.confirmCurrent(readSessionToken(request), parsed.data.code, clientIpKey(request));
      response.status(204).end();
    });

    router.post('/me/phone/code', async (request, response) => {
      const parsed = zRequestOtpRequest.safeParse(request.body);
      if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the new phone number');

      response
        .status(200)
        .json(await phoneChange.requestCode(readSessionToken(request), parsed.data.phone, clientIpKey(request)));
    });

    router.post('/me/phone', async (request, response) => {
      const parsed = zChangePhoneRequest.safeParse(request.body);
      if (!parsed.success) {
        throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the new number and the code texted to it');
      }

      response
        .status(200)
        .json(await phoneChange.change(readSessionToken(request), parsed.data, clientIpKey(request)));
    });
  }

  if (deletion) {
    router.get('/me/deletion', async (request, response) => {
      response.status(200).json(await deletion.check(readSessionToken(request)));
    });

    router.post('/me/delete', async (request, response) => {
      const parsed = zDeleteAccountRequest.safeParse(request.body);
      if (!parsed.success) {
        throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the code we texted to your number');
      }

      await deletion.deleteAccount(readSessionToken(request), parsed.data, clientIpKey(request));

      // Every session is already revoked; this just stops the browser sending
      // a dead cookie. Same attributes as it was set with, as on logout.
      response.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS).status(204).end();
    });
  }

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
        addressLine: parsed.data.addressLine,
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
