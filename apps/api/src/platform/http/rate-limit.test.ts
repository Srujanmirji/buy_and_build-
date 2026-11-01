import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

test('one IP is refused with 429 after 20 sign-in attempts, while /me stays open', async () => {
  const identity = Router();
  identity.post('/otp/request', (_request, response) => {
    response.status(204).end();
  });
  identity.get('/me', (_request, response) => {
    response.status(204).end();
  });

  const server = createApp(pino({ level: 'silent' }), identity).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const base = `http://127.0.0.1:${address.port}/v1/auth`;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      assert.equal((await fetch(`${base}/otp/request`, { method: 'POST' })).status, 204);
    }

    const refused = await fetch(`${base}/otp/request`, { method: 'POST' });
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), '900');
    assert.equal(((await refused.json()) as { code: string }).code, 'SIGN_IN_RATE_LIMITED');

    assert.equal((await fetch(`${base}/me`)).status, 204);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
