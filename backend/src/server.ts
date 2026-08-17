import pino from 'pino';

import { IdentityRepository } from '../modules/identity/identity.repository.js';
import { createIdentityRouter } from '../modules/identity/identity.routes.js';
import { IdentityService } from '../modules/identity/identity.service.js';
import { verifyDevAccessToken } from '../modules/identity/dev-verifier.js';
import { verifyMsg91AccessToken } from '../modules/identity/msg91.client.js';
import { ReferralRepository } from '../modules/referral/referral.repository.js';
import { createReferralRouter } from '../modules/referral/referral.routes.js';
import { ReferralService } from '../modules/referral/referral.service.js';
import { createApp } from './app.js';
import { database } from './database/database.js';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const port = Number.parseInt(process.env.PORT ?? '4000', 10);
const msg91AuthKey = process.env.MSG91_AUTH_KEY?.trim();

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

if (!msg91AuthKey) {
  throw new Error('MSG91_AUTH_KEY is required');
}

// Local-only escape hatch from real SMS. Guarded twice, and the second guard
// is fatal rather than a silent downgrade: a bypass that quietly disables
// itself in production would be worse than one that refuses to boot, because
// nobody would notice it had ever been set.
const useDevAuthBypass = process.env.AUTH_DEV_BYPASS === '1';

if (useDevAuthBypass && process.env.NODE_ENV === 'production') {
  throw new Error('AUTH_DEV_BYPASS must never be set in production — it disables OTP verification');
}

const identityRepository = new IdentityRepository(database);
const identityService = new IdentityService(
  identityRepository,
  useDevAuthBypass
    ? verifyDevAccessToken
    : (accessToken) => verifyMsg91AccessToken(accessToken, msg91AuthKey),
);

if (useDevAuthBypass) {
  logger.warn('AUTH_DEV_BYPASS=1 — OTP verification is DISABLED. Never run this in production.');
}
const identityRouter = createIdentityRouter(identityService);

const referralRouter = createReferralRouter(
  new ReferralService(new ReferralRepository(database)),
  identityService,
);

createApp(logger, identityRouter, referralRouter).listen(port, () => {
  logger.info({ port }, 'API listening');
});
