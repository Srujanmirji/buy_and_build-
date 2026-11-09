import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';

test('GET /health returns the service status and request ID', async () => {
  const server = createApp(pino({ level: 'silent' })).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/health`, {
      headers: { 'x-request-id': 'health-test-request' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-request-id'), 'health-test-request');
    assert.equal(response.headers.has('x-powered-by'), false);
    assert.match(response.headers.get('server-timing') ?? '', /^app;dur=\d+\.\d$/);
    assert.deepEqual(await response.json(), { status: 'ok' });
  } finally {
    server.close();
    await once(server, 'close');
  }
});
