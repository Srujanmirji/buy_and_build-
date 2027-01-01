import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { createMaterialsRouter } from './materials.routes.js';

const SELLER = '6f1c2a54-1d1e-4a37-9b55-0c8f7d3e2a10';

/** What the enquiry route accepts from the wire, before anything reaches the service. */
async function postEnquiry(body: unknown, { signedIn = true, path = 'enquiries' } = {}) {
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
    sendList: async (...args: unknown[]) => {
      calls.push(args);
      return { shops: [], unavailable: [], soldByNone: [] };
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
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/materials/${path}`, {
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

const LIST = { pincode: '580020', sellerIds: [SELLER], items: [{ skuCode: 'SKU-1', quantity: 5 }, { skuCode: 'SKU-2' }] };
const postList = (body: unknown, signedIn = true) => postEnquiry(body, { signedIn, path: 'enquiry-lists' });

test('a list reaches the service with the buyer’s own id and no phone from the request', async () => {
  const { status, calls } = await postList({ ...LIST, phone: '+919800000000' });

  assert.equal(status, 201);
  assert.deepEqual(calls, [['buyer-1', LIST]]);
});

test('a list needs a signed-in buyer', async () => {
  const { status, calls } = await postList(LIST, false);

  assert.equal(status, 401);
  assert.deepEqual(calls, []);
});

test('an empty or over-long list, six shops, a bad code or a quantity of 0 is refused', async () => {
  const many = Array.from({ length: 21 }, (_, index) => ({ skuCode: `SKU-${index}` }));
  const six = Array.from({ length: 6 }, (_, index) => SELLER.replace(/0$/, String(index)));
  for (const body of [
    { ...LIST, items: [] },
    { ...LIST, items: many },
    { ...LIST, sellerIds: six },
    { ...LIST, sellerIds: [] },
    { ...LIST, items: [{ skuCode: 'not a code' }] },
    { ...LIST, items: [{ skuCode: 'SKU-1', quantity: 0 }] },
  ]) {
    const { status, calls } = await postList(body);
    assert.equal(status, 400, JSON.stringify(body));
    assert.deepEqual(calls, []);
  }
});
