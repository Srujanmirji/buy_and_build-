import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import test from 'node:test';

import express, { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError, UpstreamServiceError } from './app-error.js';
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

test('a refused sign-in logs why, and does not tell the caller', async () => {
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
  app.get('/refused', () => {
    throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.', {
      cause: new Error('MSG91 answered HTTP 200, code none: OTP expired'),
    });
  });
  app.use(createErrorHandler(logger));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/refused`);
    assert.equal(response.status, 401);
    assert.doesNotMatch(await response.text(), /MSG91/);

    const log = JSON.parse(logLines.at(-1) ?? '') as { reason?: string };
    assert.equal(log.reason, 'MSG91 answered HTTP 200, code none: OTP expired');
  } finally {
    server.close();
    await once(server, 'close');
  }
});

/**
 * A database that cannot be reached is an outage, not a bug: the client should
 * hear "unavailable, try again", which a 500 does not say. Drizzle wraps the
 * driver's error, so the connection failure sits in the cause chain.
 */
async function statusFor(error: Error) {
  const app = express();
  app.get('/query', () => {
    throw error;
  });
  app.use(createErrorHandler(silentLogger));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/query`);
    return { status: response.status, body: (await response.json()) as { code?: string } };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

function withCode(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

test('a dropped database connection is reported as 503 SERVICE_UNAVAILABLE', async () => {
  const wrapped = new Error('Failed query: select ...', { cause: withCode('read ECONNRESET', 'ECONNRESET') });

  const { status, body } = await statusFor(wrapped);

  assert.equal(status, 503);
  assert.equal(body.code, 'SERVICE_UNAVAILABLE');
});

test('a database refusing connections while starting up is reported as 503', async () => {
  const wrapped = new Error('Failed query', { cause: withCode('the database system is starting up', '57P03') });

  assert.equal((await statusFor(wrapped)).status, 503);
});

test('a database connection timeout is reported as 503', async () => {
  const wrapped = new Error('Failed query', { cause: new Error('timeout exceeded when trying to connect') });

  assert.equal((await statusFor(wrapped)).status, 503);
});

test('a broken query on a healthy connection is still a 500', async () => {
  const wrapped = new Error('Failed query', { cause: withCode('column "nope" does not exist', '42703') });

  assert.equal((await statusFor(wrapped)).status, 500);
});

/** Calls the real app, with a stand-in router that answers what it was sent. */
async function callApp(path: string, init: RequestInit) {
  const router = Router();
  router.get('/:code', (_request, response) => void response.status(200).json({}));
  router.put('/products', (request, response) => {
    response.status(200).json({ count: (request.body as { offers: unknown[] }).offers.length });
  });
  router.post('/photo', express.raw({ type: 'image/*', limit: 1000 }), (_request, response) => {
    response.status(200).json({});
  });
  const app = createApp(
    silentLogger, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, router,
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, init);
    return {
      status: response.status,
      body: (await response.json()) as { code?: string; count?: number; detail?: string },
    };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const json = (method: string, body: string) => ({
  method,
  body,
  headers: { 'content-type': 'application/json' },
});

test('a shop can save its prices for all 500 products at once', async () => {
  const offers = Array.from({ length: 500 }, (_, index) => ({
    skuCode: `SKU-${String(index).padStart(6, '0')}`,
    pricePaise: 12_345_678,
    minimumOrderQuantity: 100,
    stockQuantity: 100_000,
    leadTimeDays: 14,
  }));

  const { status, body } = await callApp('/v1/seller/products', json('PUT', JSON.stringify({ offers })));

  assert.equal(status, 200);
  assert.equal(body.count, 500);
});

test('a request that is too large is a 413 that says so, whether text or a file', async () => {
  const text = await callApp('/v1/seller/products', json('PUT', JSON.stringify({ text: 'x'.repeat(200_000) })));
  assert.equal(text.status, 413);
  assert.equal(text.body.code, 'PAYLOAD_TOO_LARGE');
  assert.match(text.body.detail ?? '', /too large/i);

  const file = await callApp('/v1/seller/photo', {
    method: 'POST',
    body: Buffer.alloc(2000),
    headers: { 'content-type': 'image/png' },
  });
  assert.equal(file.status, 413);
  assert.equal(file.body.code, 'PAYLOAD_TOO_LARGE');
});

test('an address or body that cannot be decoded is a 400, not a server error', async () => {
  const path = await callApp('/v1/seller/%E0%A4%A', {});
  assert.equal(path.status, 400);
  assert.equal(path.body.code, 'INVALID_REQUEST');

  const encoding = await callApp('/v1/seller/products', {
    ...json('PUT', '{}'),
    headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' },
  });
  assert.equal(encoding.status, 400);
});

test("an upstream failure that carries a 4xx status is never shown as the caller's fault", async () => {
  const upstream = Object.assign(new Error('bucket says no'), { status: 403, statusCode: 403, type: 'AccessDenied' });

  assert.equal((await statusFor(upstream)).status, 500);
});

async function answerFor(method: string, error: unknown) {
  const app = express();
  app.use(() => {
    throw error;
  });
  app.use(createErrorHandler(silentLogger));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/slow`, { method });
    return { status: response.status, body: method === 'HEAD' ? '' : await response.text() };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const statementTimeout = new Error('Failed query', {
  cause: Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }),
});
const callTimeout = new Error('Provider call failed', {
  cause: new DOMException('The operation was aborted due to timeout', 'TimeoutError'),
});

for (const [name, error] of [
  ['a database statement', statementTimeout],
  ['an outbound call', callTimeout],
  ['an unwrapped outbound call', callTimeout.cause],
] as const) {
  test(`${name} that timed out answers 503 and says what to do`, async () => {
    const read = await answerFor('GET', error);
    const write = await answerFor('POST', error);

    assert.equal(read.status, 503);
    assert.equal(write.status, 503);
    assert.equal(JSON.parse(read.body).code, 'TIMED_OUT');
    assert.equal(JSON.parse(read.body).detail, 'This is taking too long. Please try again in a minute.');
    assert.equal(
      JSON.parse(write.body).detail,
      'This took too long to answer. Check whether it went through before you try again.',
    );
    assert.equal((await answerFor('HEAD', error)).status, 503);
  });
}

test('an error thrown on purpose keeps its own answer, whatever caused it', async () => {
  const answer = await answerFor(
    'POST',
    new UpstreamServiceError('PROVIDER_DOWN', 'Try later.', { cause: callTimeout.cause }),
  );

  assert.equal(JSON.parse(answer.body).code, 'PROVIDER_DOWN');
});
