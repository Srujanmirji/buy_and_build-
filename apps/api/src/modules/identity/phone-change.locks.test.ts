import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { phoneChangeFollowers } from '../../account-deletion-modules.js';
import { IdentityRepository } from './identity.repository.js';
import { IdentityService } from './identity.service.js';
import { PhoneChangeService } from './phone-change.service.js';

const WANTED = '+919845000002';

/** PGlite runs one transaction at a time, so only a real server shows the race. */
test(
  'two accounts moving to one number at once: one gets it',
  // The timeout fails a barrier that only one request reaches, instead of hanging.
  { skip: needsPostgresServer, timeout: 60_000 },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const repository = new IdentityRepository(db as never);
    // Both have their code accepted before either writes. Else a quick winner clears the
    // number's code first, and the other is rightly refused as expired: no race at all.
    let arrived = 0;
    let open: () => void;
    const bothChecked = new Promise<void>((resolve) => (open = resolve));
    const identity = new IdentityService(repository, async (token) => token, {
      send: async () => {},
      verify: async (phone) => {
        if (phone === WANTED) {
          if (++arrived === 2) open();
          await bothChecked;
        }
        return phone;
      },
    });
    const service = new PhoneChangeService(
      identity,
      repository,
      new NotificationsService(new NotificationsRepository()),
      phoneChangeFollowers,
    );
    const tokens = await Promise.all(
      ['+919845000001', '+919845000003'].map(
        async (phone) =>
          (await identity.verifyMsg91AndCreateSession({ accessToken: phone, rememberMe: true }))
            .sessionToken,
      ),
    );
    for (const [index, phone] of ['+919845000001', '+919845000003'].entries()) {
      await identity.sendOtp(phone, 'here');
      await service.confirmCurrent(tokens[index], '123456', 'here');
    }
    await identity.sendOtp(WANTED, 'here');

    const results = await Promise.allSettled(
      tokens.map((token) => service.change(token, { phone: WANTED, code: '123456' }, 'here')),
    );

    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    assert.equal(lost.reason.code, 'PHONE_IN_USE');
    const { rows } = await pool.query(`select 1 from notifications.notifications`);
    assert.equal(rows.length, 1);
  },
);
