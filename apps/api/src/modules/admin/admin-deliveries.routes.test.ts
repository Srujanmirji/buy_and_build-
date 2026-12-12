import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { zAdminDeliveryPage } from '@buybuild/contracts/schemas';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createAdminRouter } from './admin.routes.js';

/** The Deliveries list is for admins only; a driver is turned away like a buyer. */
const ROW = {
  orderCode: 'BNB-2026-000001',
  status: 'dispatched',
  paidAt: new Date('2026-12-01T10:00:00Z'),
  sellerName: 'Dharwad Traders',
  deliveryPincode: '580021',
  deliverySlot: 'Tomorrow morning',
  totalPaise: 4_889_000,
  dispatchedAt: new Date('2026-12-01T12:00:00Z'),
  collectedBy: { id: '11111111-1111-4111-8111-111111111111', name: 'Ravi Driver', role: 'driver' },
};

async function withServer(
  run: (get: (query: string, as?: string) => Promise<Response>, calls: unknown[]) => Promise<void>,
) {
  const calls: unknown[] = [];
  const repository = {
    deliveriesForAdmin: async (input: unknown) => {
      calls.push(input);
      return { items: [ROW], hasMore: true };
    },
  };
  const identity = {
    // The real guard admits role 'admin' only; a driver passes requireDriver, never this.
    requireAdmin: async (token: string | undefined) => {
      if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1' };
    },
  };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(repository as never, identity as never, none, none, none, none, none, none, none, none);
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const get = (query: string, as = 'admin') =>
    fetch(`http://127.0.0.1:${address.port}/v1/admin/deliveries${query}`, {
      headers: { cookie: `${SESSION_COOKIE}=${as}` },
    });

  try {
    await run(get, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('defaults to the open view, 25 a page, and rows come back as the contract', async () => {
  await withServer(async (get, calls) => {
    const response = await get('');

    assert.equal(response.status, 200);
    assert.deepEqual(calls, [{ view: 'open', limit: 25, offset: 0 }]);
    const body: unknown = await response.json();
    assert.ok(zAdminDeliveryPage.safeParse(body).success, 'matches the contract');
    assert.deepEqual(body, {
      items: [
        { ...ROW, paidAt: '2026-12-01T10:00:00.000Z', dispatchedAt: '2026-12-01T12:00:00.000Z' },
      ],
      hasMore: true,
    });
  });
});

test('the returns view and paging pass through', async () => {
  await withServer(async (get, calls) => {
    assert.equal((await get('?view=returns&limit=50&offset=10000')).status, 200);
    assert.deepEqual(calls, [{ view: 'returns', limit: 50, offset: 10_000 }]);
  });
});

test('buyers, sellers and drivers are refused before anything is read', async () => {
  await withServer(async (get, calls) => {
    for (const as of ['buyer', 'seller', 'driver'])
      assert.equal((await get('', as)).status, 403, as);

    assert.deepEqual(calls, []);
  });
});

test('a bad view, limit or offset is a 400 and nothing is read', async () => {
  await withServer(async (get, calls) => {
    for (const query of [
      '?view=all',
      '?limit=51',
      '?limit=0',
      '?offset=10001',
      '?offset=-1',
      '?limit=2.5',
    ]) {
      const response = await get(query);
      assert.equal(response.status, 400, query);
      assert.equal(((await response.json()) as { code: string }).code, 'INVALID_QUERY', query);
    }

    assert.deepEqual(calls, []);
  });
});
