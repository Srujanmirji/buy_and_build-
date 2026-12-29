import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { zAdminPremium } from '@buybuild/contracts/schemas';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import type { PremiumSettingsRow } from '../premium/premium.repository.js';
import { PremiumService } from '../premium/premium.service.js';
import { createAdminRouter } from './admin.routes.js';

/**
 * The membership settings, including how many numbers everyone may reveal a
 * month: admins only, checked by the real service, and every change audited.
 */
async function withServer(
  run: (
    send: (method: string, as?: string, body?: unknown) => Promise<Response>,
    stored: () => PremiumSettingsRow,
    audited: unknown[],
  ) => Promise<void>,
) {
  let row: PremiumSettingsRow = {
    isEnabled: true,
    pricePaise: 49_900n,
    freeTrialMonths: 3,
    freeMonthlyReveals: 5,
    memberMonthlyReveals: 50,
    isBillingEnabled: false,
    isOwnerBillingEnabled: false,
    ownerPricePaise: 49_900n,
    previousPricePaise: null,
    priceChangedAt: null,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  };
  const premium = new PremiumService({
    getSettings: async () => row,
    saveSettings: async (input) => {
      row = { ...row, ...input, updatedAt: new Date('2026-12-15T00:00:00Z') };
      return row;
    },
    findNoticeSeenAt: async () => null,
    markNoticeSeen: async () => undefined,
  });
  const audited: unknown[] = [];
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1' };
    },
    requireRecentStaffRole: async (token: string | undefined) => identity.requireAdmin(token),
  };
  const audit = { record: async (entry: unknown) => void audited.push(entry) };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(none, identity as never, audit as never, none, premium, none, none, none, none, none);
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const send = (method: string, as = 'admin', body?: unknown) =>
    fetch(`http://127.0.0.1:${address.port}/v1/admin/premium`, {
      method,
      headers: {
        cookie: `${SESSION_COOKIE}=${as}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  try {
    await run(send, () => row, audited);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const SAVE = { isEnabled: true, pricePaise: 49_900, freeTrialMonths: 3 };

test('an admin sees the reveal allowance, shaped as the contract says', async () => {
  await withServer(async (send) => {
    const response = await send('GET');
    assert.equal(response.status, 200);

    const body = zAdminPremium.parse(await response.json());
    assert.equal(body.freeMonthlyReveals, 5);
  });
});

test('an admin changes the reveal allowance, and the change is audited', async () => {
  await withServer(async (send, stored, audited) => {
    const response = await send('PUT', 'admin', { ...SAVE, freeMonthlyReveals: 7 });
    assert.equal(response.status, 200);
    assert.equal(zAdminPremium.parse(await response.json()).freeMonthlyReveals, 7);
    assert.equal(stored().freeMonthlyReveals, 7);

    assert.equal(audited.length, 1);
    const [entry] = audited as {
      action: string;
      actorUserId: string;
      detail: { before: { freeMonthlyReveals: number }; after: { freeMonthlyReveals: number } };
    }[];
    assert.equal(entry!.action, 'premium.settings.changed');
    assert.equal(entry!.actorUserId, 'admin-1');
    assert.equal(entry!.detail.before.freeMonthlyReveals, 5);
    assert.equal(entry!.detail.after.freeMonthlyReveals, 7);
  });
});

test('refuses an allowance of 0 or 1001, saves nothing and audits nothing', async () => {
  await withServer(async (send, stored, audited) => {
    for (const freeMonthlyReveals of [0, 1001]) {
      const response = await send('PUT', 'admin', { ...SAVE, freeMonthlyReveals });
      assert.equal(response.status, 400, `must refuse ${freeMonthlyReveals}`);
      assert.equal(((await response.json()) as { code: string }).code, 'INVALID_REVEAL_ALLOWANCE');
    }
    assert.equal(stored().freeMonthlyReveals, 5);
    assert.equal(audited.length, 0);
  });
});

test('someone who is not an admin cannot change the allowance', async () => {
  await withServer(async (send, stored, audited) => {
    const response = await send('PUT', 'buyer', { ...SAVE, freeMonthlyReveals: 1000 });
    assert.equal(response.status, 403);
    assert.equal(stored().freeMonthlyReveals, 5);
    assert.equal(audited.length, 0);
  });
});
