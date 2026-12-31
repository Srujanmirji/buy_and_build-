import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { createMaterialsRouter } from './materials.routes.js';

const SELLER = '6f1c2a54-1d1e-4a37-9b55-0c8f7d3e2a10';

/** What the enquiry route accepts from the wire, before anything reaches the service. */
async function postEnquiry(body: unknown, { signedIn = true } = {}) {
  const calls: unknown[] = [];
  const shops = {
    sellersNearby: async () => ({ items: [] }),
    sellerShop: async () => {
      throw new Error('not called');
    },
    sellersStocking: async () => ({ items: [] }),
  };
  const enquiries = {
    send: async (...args: unknown[]) => {
      calls.push(args);
      return { sentTo: [], alreadySent: [] };
    },
  };
  const identity = {
    requireUser: async () => {
      if (!signedIn) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in first');
      return { id: 'buyer-1' };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    createMaterialsRouter(shops as never, enquiries as never, identity as never, { getPublic: async () => ({ isOpen: false }) }),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/materials/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, calls };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('a signed-in buyer’s enquiry reaches the service with their own id', async () => {
  const body = { pincode: '580020', sellerIds: [SELLER], skuCode: 'SKU-1', quantity: 50 };
  const { status, calls } = await postEnquiry(body);

  assert.equal(status, 201);
  assert.deepEqual(calls, [['buyer-1', body]]);
});

test('an enquiry needs a signed-in buyer', async () => {
  const { status, calls } = await postEnquiry({ pincode: '580020', sellerIds: [SELLER] }, { signedIn: false });

  assert.equal(status, 401);
  assert.deepEqual(calls, []);
});

test('no sellers, more than five, or a bad pincode is refused', async () => {
  const six = Array.from({ length: 6 }, (_, index) => SELLER.replace(/0$/, String(index)));
  for (const body of [
    { pincode: '580020', sellerIds: [] },
    { pincode: '580020', sellerIds: six },
    { pincode: '58002', sellerIds: [SELLER] },
  ]) {
    const { status, calls } = await postEnquiry(body);
    assert.equal(status, 400, JSON.stringify(body));
    assert.deepEqual(calls, []);
  }
});

test('a phone number in the request never reaches the service: it comes from the account', async () => {
  const { status, calls } = await postEnquiry({ pincode: '580020', sellerIds: [SELLER], phone: '+919800000000' });

  assert.equal(status, 201);
  assert.deepEqual(calls, [['buyer-1', { pincode: '580020', sellerIds: [SELLER] }]]);
});
