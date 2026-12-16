import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express from 'express';
import { pino } from 'pino';

import { createErrorHandler } from '../../../platform/http/error.middleware.js';
import { createListingDocumentsRouter } from './listing-documents.routes.js';

const LISTING = '11111111-1111-4111-8111-111111111111';

test('the admin document list is asked for as the signed-in admin, who is then logged', async (t) => {
  const asked: unknown[][] = [];
  const documents = {
    listForReview: async (...args: unknown[]) => {
      asked.push(args);
      return [];
    },
  };
  const identity = { requireAdmin: async () => ({ id: 'admin-7', role: 'admin' }) };
  const app = express();
  app.use(createListingDocumentsRouter(documents as never, identity as never));
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  const response = await fetch(`http://127.0.0.1:${port}/admin/${LISTING}/documents`);

  assert.equal(response.status, 200);
  assert.deepEqual(asked, [[LISTING, 'admin-7']]);
});

async function serve(t: test.TestContext, documents: object) {
  const identity = { requireAdmin: async () => ({ id: 'admin-7', role: 'admin' }) };
  const app = express();
  app.use(express.json());
  app.use(createListingDocumentsRouter(documents as never, identity as never));
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('rejecting documents passes the outcome and reason on as the signed-in admin', async (t) => {
  const asked: unknown[][] = [];
  const base = await serve(t, {
    review: async (...args: unknown[]) => {
      asked.push(args);
      return { listingCode: 'PROP-1', outcome: 'rejected' };
    },
  });

  const response = await post(`${base}/admin/${LISTING}/documents/review`, {
    outcome: 'rejected',
    reason: 'The deed is for another plot.',
  });

  assert.equal(response.status, 200);
  assert.deepEqual(asked, [[LISTING, 'rejected', 'The deed is for another plot.', 'admin-7']]);
});

test('a document review without a reason, or with an unknown outcome, is refused', async (t) => {
  const asked: unknown[] = [];
  const base = await serve(t, { review: async () => asked.push(1) });

  for (const body of [{ outcome: 'rejected' }, { outcome: 'rejected', reason: 'no' }, { outcome: 'maybe', reason: 'because' }]) {
    assert.equal((await post(`${base}/admin/${LISTING}/documents/review`, body)).status, 400);
  }
  assert.equal(asked.length, 0);
});

test('a reason sent with the verified badge reaches the service', async (t) => {
  const asked: unknown[][] = [];
  const base = await serve(t, {
    verify: async (...args: unknown[]) => {
      asked.push(args);
      return { listingCode: 'PROP-1', isVerified: false };
    },
  });

  const response = await fetch(`${base}/admin/${LISTING}/verification`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isVerified: false, reason: 'Deed was forged.' }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(asked, [[LISTING, false, 'admin-7', 'Deed was forged.']]);
});
