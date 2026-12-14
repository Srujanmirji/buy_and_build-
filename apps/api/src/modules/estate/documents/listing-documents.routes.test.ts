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
