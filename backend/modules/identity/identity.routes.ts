import { zVerifyMsg91AccessTokenRequest } from '@buybuild/contracts/schemas';
import { Router, type CookieOptions } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from './identity.service.js';

const SESSION_COOKIE = '__Host-bnb_session';

type Service = Pick<IdentityService, 'verifyMsg91AndCreateSession'>;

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

  return router;
}
