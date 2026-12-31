import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

/** The two headers on an answer, a refusal and an error, as `[sniffing, https only]`. */
async function headersWhen(nodeEnv: string) {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;

  const geo = Router();
  geo.get('/ok', (_request, response) => {
    response.json({});
  });
  geo.get('/broken', async () => {
    throw new Error('the database went away');
  });
  // A route that sets it itself, as the photo routes do, must not send it twice.
  geo.get('/photo', (_request, response) => {
    response.set({ 'X-Content-Type-Options': 'nosniff' }).send('photo');
  });
  // geoRouter is createApp's fifth argument, mounted at /v1/geo.
  const args: Parameters<typeof createApp> = [pino({ level: 'silent' })];
  args[5] = geo;
  const server = createApp(...args).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const seen: [number, string | null, string | null][] = [];
    for (const path of ['/v1/geo/ok', '/v1/geo/photo', '/v1/nowhere', '/v1/geo/broken']) {
      const response = await fetch(`http://127.0.0.1:${address.port}${path}`);
      await response.arrayBuffer();
      seen.push([
        response.status,
        response.headers.get('x-content-type-options'),
        response.headers.get('strict-transport-security'),
      ]);
    }
    return seen;
  } finally {
    server.close();
    await once(server, 'close');
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
}

test('every live answer says not to guess its type, and to come back over https', async () => {
  const https = 'max-age=31536000; includeSubDomains; preload';

  assert.deepEqual(await headersWhen('production'), [
    [200, 'nosniff', https],
    [200, 'nosniff', https],
    [404, 'nosniff', https],
    [500, 'nosniff', https],
  ]);
});

test('development, which is http, is not told to use https', async () => {
  assert.deepEqual(await headersWhen('development'), [
    [200, 'nosniff', null],
    [200, 'nosniff', null],
    [404, 'nosniff', null],
    [500, 'nosniff', null],
  ]);
});
