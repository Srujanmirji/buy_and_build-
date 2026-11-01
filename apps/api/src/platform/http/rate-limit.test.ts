import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

test('one visitor is refused with 429 after 20 sign-in attempts, without locking out others', async () => {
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

    // Every test request arrives from 127.0.0.1, as every real one arrives from
    // Railway's proxy; X-Real-IP is what tells the visitors apart.
    const from = (ip: string) => ({ method: 'POST', headers: { 'x-real-ip': ip } });

    for (let attempt = 0; attempt < 20; attempt += 1) {
      assert.equal((await fetch(`${base}/otp/request`, from('198.51.100.1'))).status, 204);
    }

    const refused = await fetch(`${base}/otp/request`, from('198.51.100.1'));
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), '900');
    assert.equal(((await refused.json()) as { code: string }).code, 'SIGN_IN_RATE_LIMITED');

    // A second visitor behind the same proxy is not caught by the first one's limit.
    assert.equal((await fetch(`${base}/otp/request`, from('198.51.100.2'))).status, 204);

    assert.equal((await fetch(`${base}/me`, { headers: { 'x-real-ip': '198.51.100.1' } })).status, 204);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
