import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';

import express from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ServiceUnavailableError } from '../http/app-error.js';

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

test('GET /health/recent turns 503 when requests fail, and its own answers do not count', async () => {
  const routes = express.Router();
  routes.get('/fail', () => {
    throw new Error('boom');
  });
  routes.get('/fine', (_request, response) => {
    response.json({});
  });
  const server = createApp(pino({ level: 'silent' }), routes).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const get = (path: string) => fetch(`http://127.0.0.1:${address.port}${path}`);

    const before = await get('/health/recent');
    assert.equal(before.status, 200);
    assert.deepEqual(await before.json(), { status: 'ok' });

    for (let i = 0; i < 5; i += 1) assert.equal((await get('/v1/auth/fail')).status, 500);

    for (let i = 0; i < 10; i += 1) {
      const response = await get('/health/recent');
      assert.equal(response.status, 503);
      assert.equal(((await response.json()) as { code?: string }).code, 'ERRORS_HIGH');
    }

    // Addresses that do not exist do not water the failures down.
    for (let i = 0; i < 100; i += 1) assert.equal((await get('/nothing-here')).status, 404);
    assert.equal((await get('/health/recent')).status, 503);

    // Enough good requests to bring the five failures under 5%. Had the 503s
    // above been counted, it would stay red.
    for (let i = 0; i < 100; i += 1) assert.equal((await get('/v1/auth/fine')).status, 200);
    assert.equal((await get('/health/recent')).status, 200);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('GET /health/recent does not count what is switched off on purpose', async () => {
  const routes = express.Router();
  routes.get('/closed', () => {
    throw new ServiceUnavailableError('ORDERING_CLOSED', 'Online ordering has not opened yet.');
  });
  const server = createApp(pino({ level: 'silent' }), routes).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const get = (path: string) => fetch(`http://127.0.0.1:${address.port}${path}`);

    for (let i = 0; i < 10; i += 1) assert.equal((await get('/v1/auth/closed')).status, 503);
    assert.equal((await get('/health/recent')).status, 200);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('GET /health/recent counts reads whose callers gave up waiting', async () => {
  const routes = express.Router();
  routes.get('/never', () => {
    // Never answers.
  });
  const server = createApp(pino({ level: 'silent' }), routes).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const url = (path: string) => `http://127.0.0.1:${address.port}${path}`;

    // A read that carries a body is not one of ours, and is left out.
    const odd = Array.from({ length: 20 }, () => {
      const request = http.get(url('/v1/auth/never'), { headers: { 'content-length': 2 } });
      request.on('error', () => undefined).write('{}');
      return request;
    });
    await setTimeout(2_200);
    for (const request of odd) request.destroy();
    await setTimeout(50);
    assert.equal((await fetch(url('/health/recent'))).status, 200);

    await Promise.all(
      Array.from({ length: 20 }, () =>
        assert.rejects(fetch(url('/v1/auth/never'), { signal: AbortSignal.timeout(2_200) })),
      ),
    );
    const response = await fetch(url('/health/recent'));
    assert.equal(response.status, 503);
    assert.equal(((await response.json()) as { code?: string }).code, 'SLOW');
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  }
});
