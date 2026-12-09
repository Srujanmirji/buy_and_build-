import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

/**
 * The per-request log line is what error rate and latency are counted from,
 * so it must name the route that answered: the pattern, not the order code,
 * and still the right one when the answer is an error.
 */
test('each request is logged with the route pattern that answered it', async () => {
  const lines: Array<Record<string, unknown>> = [];
  const logger = pino(
    new Writable({
      write(chunk, _encoding, done) {
        lines.push(JSON.parse(String(chunk)) as Record<string, unknown>);
        done();
      },
    }),
  );

  const geo = Router();
  geo.get('/pincodes/:pincode', (_request, response) => {
    response.json({});
  });
  geo.get('/pincodes/:pincode/areas', async () => {
    throw new Error('the database went away');
  });
  // geoRouter is createApp's fifth argument, mounted at /v1/geo.
  const args: Parameters<typeof createApp> = [logger];
  args[5] = geo;
  const server = createApp(...args).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    for (const path of [
      '/v1/geo/pincodes/580020?x=1',
      '/v1/geo/pincodes/580020/areas',
      '/v1/nowhere',
    ]) {
      await (await fetch(`http://127.0.0.1:${address.port}${path}`)).arrayBuffer();
    }
  } finally {
    server.close();
    await once(server, 'close');
  }

  const completed = lines
    .filter((line) => line.msg === 'request completed')
    .map(({ statusCode, route }) => [statusCode, route]);
  assert.deepEqual(completed, [
    [200, '/v1/geo/pincodes/:pincode'],
    [500, '/v1/geo/pincodes/:pincode/areas'],
    [404, undefined],
  ]);
});
