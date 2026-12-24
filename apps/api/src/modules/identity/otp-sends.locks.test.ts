import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { IdentityRepository } from './identity.repository.js';
import { IdentityService, OTP_ADDRESS_TEXTS_PER_HOUR } from './identity.service.js';

/** PGlite runs one transaction at a time, so only a real server shows sends counting at once. */
test(
  'one address texting many numbers at once stops exactly at its limit',
  { skip: needsPostgresServer },
  async (t) => {
    const { db } = await scratchPostgres(t);
    let sent = 0;
    const service = new IdentityService(
      new IdentityRepository(db as never),
      async () => assert.fail('no token is checked here'),
      {
        send: async () => {
          sent += 1;
        },
        verify: async (phone) => phone,
      },
    );

    await Promise.all(
      Array.from({ length: 80 }, (_, n) =>
        service.sendOtp(`+9198000001${String(n).padStart(2, '0')}`, '203.0.113.9'),
      ),
    );

    assert.equal(sent, OTP_ADDRESS_TEXTS_PER_HOUR);
  },
);
