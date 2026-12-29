import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { zUnappliedPayment, zUnappliedPaymentList } from '@buybuild/contracts/schemas';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createAdminRouter } from './admin.routes.js';

/** Payments to refund: admins only, shaped as the contract says, and every action audited. */
const ID = '11111111-1111-4111-8111-111111111111';
const ITEM = {
  id: ID,
  orderCode: 'BNB-2026-000001',
  amountPaise: 256_000,
  reason: 'order_cancelled',
  status: 'open',
  refundAttempts: 0,
  refundFailure: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  settledAt: null,
};

async function withServer(
  run: (
    send: (method: string, path: string, as?: string, body?: unknown) => Promise<Response>,
    calls: unknown[],
    audited: unknown[],
  ) => Promise<void>,
) {
  const calls: unknown[] = [];
  const audited: unknown[] = [];
  const unapplied = {
    list: async () => [ITEM],
    refund: async (id: string, adminId: string) => {
      calls.push(['refund', id, adminId]);
      return { ...ITEM, status: 'refunded', refundAttempts: 1 };
    },
    resolve: async (id: string, body: unknown, adminId: string) => {
      calls.push(['resolve', id, body, adminId]);
      return { ...ITEM, status: 'resolved' };
    },
  };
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
  const admin = createAdminRouter(none, identity as never, audit as never, none, none, none, none, none, none, none, unapplied as never);
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const send = (method: string, path: string, as = 'admin', body?: unknown) =>
    fetch(`http://127.0.0.1:${address.port}/v1/admin/unapplied-payments${path}`, {
      method,
      headers: {
        cookie: `${SESSION_COOKIE}=${as}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  try {
    await run(send, calls, audited);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('lists payments to refund, as the contract says', async () => {
  await withServer(async (send) => {
    const response = await send('GET', '');
    assert.equal(response.status, 200);
    assert.ok(zUnappliedPaymentList.safeParse(await response.json()).success);
  });
});

test('refund passes the admin, answers the payment, and is audited', async () => {
  await withServer(async (send, calls, audited) => {
    const response = await send('POST', `/${ID}/refund`);
    assert.equal(response.status, 200);
    assert.ok(zUnappliedPayment.safeParse(await response.json()).success);
    assert.deepEqual(calls, [['refund', ID, 'admin-1']]);
    assert.deepEqual(audited, [
      {
        actorUserId: 'admin-1',
        action: 'unapplied_payment.refund.refunded',
        subjectType: 'unapplied_payment',
        subjectId: ID,
        detail: {
          amountPaise: 256_000,
          orderCode: 'BNB-2026-000001',
          reason: 'order_cancelled',
          refundAttempts: 1,
          refundFailure: null,
        },
      },
    ]);
  });
});

test('resolve passes the note and the admin, and is audited', async () => {
  await withServer(async (send, calls, audited) => {
    const response = await send('POST', `/${ID}/resolve`, 'admin', {
      note: 'Refunded in the dashboard',
    });
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [['resolve', ID, { note: 'Refunded in the dashboard' }, 'admin-1']]);
    assert.equal((audited[0] as { action: string }).action, 'unapplied_payment.resolve');
  });
});

test('buyers and drivers are turned away from every one of them', async () => {
  await withServer(async (send, calls, audited) => {
    for (const [method, path] of [
      ['GET', ''],
      ['POST', `/${ID}/refund`],
      ['POST', `/${ID}/resolve`],
    ] as const) {
      assert.equal(
        (await send(method, path, 'buyer', method === 'POST' ? { note: 'x' } : undefined)).status,
        403,
      );
    }
    assert.deepEqual(calls, []);
    assert.deepEqual(audited, []);
  });
});
