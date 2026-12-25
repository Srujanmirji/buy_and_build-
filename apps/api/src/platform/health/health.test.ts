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

test('GET /health returns 503 when the database does not answer', async () => {
  // checkDatabase is createApp's last argument, after the logger and 19 routers.
  const args: Parameters<typeof createApp> = [pino({ level: 'silent' })];
  args[20] = async () => {
    throw new Error('connect ECONNREFUSED');
  };
  const server = createApp(...args).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/health`);

    assert.equal(response.status, 503);
    assert.match(response.headers.get('content-type') ?? '', /application\/problem\+json/);
    const body = (await response.json()) as { code?: string };
    assert.equal(body.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(body), /ECONNREFUSED/);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('GET /live answers 200 without asking the database', async () => {
  let asked = 0;
  const args: Parameters<typeof createApp> = [pino({ level: 'silent' })];
  args[20] = async () => {
    asked += 1;
    throw new Error('connect ECONNREFUSED');
  };
  const server = createApp(...args).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/live`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
    assert.equal(asked, 0);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
