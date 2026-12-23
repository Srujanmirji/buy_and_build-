import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

/** Statuses and codes of one call per set of headers, with MIN_APP_VERSION as given. */
async function answers(minimum: string | undefined, calls: Array<Record<string, string>>) {
  if (minimum === undefined) delete process.env.MIN_APP_VERSION;
  else process.env.MIN_APP_VERSION = minimum;
  const identity = Router();
  identity.get('/me', (_request, response) => void response.status(200).json({ code: 'OK' }));
  const server = createApp(pino({ level: 'silent' }), identity).listen(0, '127.0.0.1');
  delete process.env.MIN_APP_VERSION;
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const found = [];
    for (const headers of calls) {
      const response = await fetch(`http://127.0.0.1:${address.port}/v1/auth/me`, { headers });
      found.push(`${response.status} ${((await response.json()) as { code: string }).code}`);
    }
    return found;
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const app = (version: string, platform = 'android') => ({
  'x-app-platform': platform,
  'x-app-version': version,
});
const OLD = '426 APP_UPDATE_REQUIRED';
const OK = '200 OK';

test('an app below the minimum version is told to update', async () => {
  assert.deepEqual(
    await answers('1.10.0', [app('1.9.9'), app('1.9.9', 'ios'), app('1.9'), app('0.99.99')]),
    [OLD, OLD, OLD, OLD],
  );
});

test('an app at or above the minimum, and anything that is not our app, is served', async () => {
  assert.deepEqual(
    await answers('1.10.0', [
      app('1.10.0'),
      app('1.10'),
      app('1.11.0'),
      app('2.0.0'),
      app('1.0.0', 'web'),
      {},
      { 'x-app-version': '1.0.0' },
      { 'x-app-platform': 'android' },
      app('unknown'),
    ]),
    Array(9).fill(OK),
  );
});

test('an unset, empty or unreadable setting blocks nobody and does not stop the API', async () => {
  for (const setting of [undefined, '', ' ', 'latest', '1.x', '-1']) {
    assert.deepEqual(await answers(setting, [app('0.0.1')]), [OK], String(setting));
  }
});
