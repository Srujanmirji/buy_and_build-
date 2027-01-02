import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { orderingClosed } from './ordering.service.js';
import { createOrdersRouter } from './orders.routes.js';

/**
 * The website offers no checkout until ordering opens, but hiding a button
 * does not stop anyone calling the API. With live Cashfree keys set, an order
 * placed that way takes real money for a delivery nobody is ready to make. So
 * the server keeps its own switch, and only an admin gets past it, to make
 * the first small real payment before launch.
 */
async function serve(t: test.TestContext, isOpen: boolean) {
  const asked: string[] = [];
  const orders = {
    place: async () => {
      asked.push('place');
      return { orderCode: 'BB-0001' };
    },
    findPlaced: async () => null,
    // The real one opens nothing when told ordering is closed (payment.integration.test.ts).
    startPayment: async (_orderCode: string, _userId: string, isOpen: boolean) => {
      if (!isOpen) throw orderingClosed();
      asked.push('pay');
      return { orderCode: 'BB-0001' };
    },
    cancel: async () => {
      asked.push('cancel');
      return { orderCode: 'BB-0001' };
    },
  };
  // A bearer token stands in for a session, and names the role.
  const identity = {
    requireUser: async (token: string | undefined) => ({
      id: 'user-1',
      role: token,
      staffRoles: token === 'admin' ? ['head_admin'] : [],
      // A staff sign-in that has run out comes back with no roles.
      isStaffSessionOver: token === 'lapsed-staff',
    }),
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(
      orders as never,
      identity as never,
      { categories: async () => [] } as never,
      { isOpen: async () => isOpen },
    ),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const messages: string[] = [];
  const post = async (path: string, role: string, body: unknown = {}) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${role}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await response.json()) as { code?: string; detail?: string };
    messages.push(answer.detail ?? '');
    return { status: response.status, code: answer.code };
  };
  return { asked, post, messages };
}

const ORDER = {
  items: [{ offerId: '00000000-0000-4000-8000-000000000001', quantity: 1 }],
  delivery: {
    name: 'Asha',
    phone: '9800000001',
    pincode: '580020',
    address: 'Dharwad',
    slot: 'morning',
  },
};

test('while ordering is closed, a buyer can neither order nor pay', async (t) => {
  const { asked, post } = await serve(t, false);

  assert.deepEqual(await post('/orders/BB-0001/payment', 'buyer'), {
    status: 503,
    code: 'ORDERING_CLOSED',
  });
  assert.equal((await post('/orders', 'buyer', ORDER)).code, 'ORDERING_CLOSED');
  assert.deepEqual(asked, []);
});

test('while ordering is closed, checkout tells staff who need a fresh sign-in what to do', async (t) => {
  const { asked, post, messages } = await serve(t, false);

  assert.deepEqual(await post('/orders', 'lapsed-staff', ORDER), {
    status: 503,
    code: 'ORDERING_CLOSED',
  });
  await post('/orders', 'buyer', ORDER);

  assert.match(messages[0] ?? '', /sign out and sign in again/);
  assert.equal(messages[1], orderingClosed().message);
  assert.deepEqual(asked, []);
});

test('while ordering is closed, an admin can still pay, for the first real test payment', async (t) => {
  const { asked, post } = await serve(t, false);

  assert.equal((await post('/orders/BB-0001/payment', 'admin')).status, 200);
  assert.deepEqual(asked, ['pay']);
});

test('while ordering is closed, an order already placed can still be cancelled', async (t) => {
  const { asked, post } = await serve(t, false);

  assert.equal((await post('/orders/BB-0001/cancel', 'buyer')).status, 200);
  assert.deepEqual(asked, ['cancel']);
});

test('once ordering is open, a buyer pays as before', async (t) => {
  const { asked, post } = await serve(t, true);

  assert.equal((await post('/orders/BB-0001/payment', 'buyer')).status, 200);
  assert.deepEqual(asked, ['pay']);
});
