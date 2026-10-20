import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import test from 'node:test';

import express from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';
import { UpstreamServiceError } from './app-error.js';
import { createErrorHandler } from './error.middleware.js';

const silentLogger = pino({ level: 'silent' });

test('unknown routes return an RFC problem with the request ID', async () => {
  const server = createApp(silentLogger).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/missing`, {
      headers: { 'x-request-id': 'missing-route-request' },
    });

    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type') ?? '', /^application\/problem\+json/);
    assert.deepEqual(await response.json(), {
      code: 'ROUTE_NOT_FOUND',
      detail: 'No route matches GET /missing',
      requestId: 'missing-route-request',
      status: 404,
      title: 'Not Found',
      type: 'about:blank',
    });
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('unknown errors return 500 without leaking internal details', async () => {
  const app = express();
  app.get('/failure', () => {
    throw new Error('private database detail');
  });
  app.use(createErrorHandler(silentLogger));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/failure`);
    const body = await response.text();

    assert.equal(response.status, 500);
    assert.match(response.headers.get('content-type') ?? '', /^application\/problem\+json/);
    assert.equal(body.includes('private database detail'), false);
    assert.deepEqual(JSON.parse(body), {
      code: 'INTERNAL_ERROR',
      status: 500,
      title: 'Internal Server Error',
      type: 'about:blank',
    });
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('server errors log their underlying cause', async () => {
  const logLines: string[] = [];
  const logger = pino(
    new Writable({
      write(chunk, _encoding, callback) {
        logLines.push(chunk.toString());
        callback();
      },
    }),
  );
  const app = express();
  app.get('/upstream-failure', () => {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'OTP provider unavailable', {
      cause: new Error('MSG91 timed out'),
    });
  });
  app.use(createErrorHandler(logger));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/upstream-failure`);
    assert.equal(response.status, 502);

    const log = JSON.parse(logLines.at(-1) ?? '') as {
      err?: { message?: string };
      level?: number;
    };

    assert.equal(log.level, 50);
    assert.match(log.err?.message ?? '', /MSG91 timed out/);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
