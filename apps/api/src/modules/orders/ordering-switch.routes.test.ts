import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { createOrdersRouter } from './orders.routes.js';

/**
 * Online ordering is hidden on the website until launch, but hiding a button
 * does not stop anyone calling the API. With live Cashfree keys set, an order
 * placed that way takes real money for a delivery nobody is ready to make. So
 * the server keeps its own switch, and only an admin gets past it, to make
 * the first small real payment before launch.
 */
async function serve(t: test.TestContext) {
  const asked: string[] = [];
  const orders = {
    place: async () => {
      asked.push('place');
      return { orderCode: 'BB-0001' };
    },
    startPayment: async () => {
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
    }),
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createOrdersRouter(orders as never, identity as never, { categories: async () => [] } as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');

  const post = async (path: string, role: string, body: unknown = {}) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${role}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, code: ((await response.json()) as { code?: string }).code };
  };
  return { asked, post };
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

function ordering(t: test.TestContext, value: string | undefined) {
  const saved = process.env.MATERIALS_ORDERING;
  t.after(() => {
    if (saved === undefined) delete process.env.MATERIALS_ORDERING;
    else process.env.MATERIALS_ORDERING = saved;
  });
  if (value === undefined) delete process.env.MATERIALS_ORDERING;
  else process.env.MATERIALS_ORDERING = value;
}

test('while ordering is closed, a buyer can neither order nor pay', async (t) => {
  ordering(t, undefined);
  const { asked, post } = await serve(t);

  assert.deepEqual(await post('/orders/BB-0001/payment', 'buyer'), {
    status: 503,
    code: 'ORDERING_CLOSED',
  });
  assert.equal((await post('/orders', 'buyer', ORDER)).code, 'ORDERING_CLOSED');
  assert.deepEqual(asked, []);
});

test('only the word "true" opens ordering', async (t) => {
  ordering(t, 'yes');
  const { asked, post } = await serve(t);

  assert.equal((await post('/orders/BB-0001/payment', 'buyer')).status, 503);
  assert.deepEqual(asked, []);
});

test('while ordering is closed, an admin can still pay, for the first real test payment', async (t) => {
  ordering(t, undefined);
  const { asked, post } = await serve(t);

  assert.equal((await post('/orders/BB-0001/payment', 'admin')).status, 200);
  assert.deepEqual(asked, ['pay']);
});

test('while ordering is closed, an order already placed can still be cancelled', async (t) => {
  ordering(t, undefined);
  const { asked, post } = await serve(t);

  assert.equal((await post('/orders/BB-0001/cancel', 'buyer')).status, 200);
  assert.deepEqual(asked, ['cancel']);
});

test('once ordering is open, a buyer pays as before', async (t) => {
  ordering(t, 'true');
  const { asked, post } = await serve(t);

  assert.equal((await post('/orders/BB-0001/payment', 'buyer')).status, 200);
  assert.deepEqual(asked, ['pay']);
});
