import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

test('one visitor is refused with 429 after 160 sign-in attempts, without locking out others', async () => {
  const identity = Router();
  identity.post('/otp/request', (_request, response) => {
    response.status(204).end();
  });
  identity.post('/me/phone', (_request, response) => {
    response.status(204).end();
  });
  identity.post('/me/phone/code', (_request, response) => {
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

    for (let attempt = 0; attempt < 160; attempt += 1) {
      assert.equal((await fetch(`${base}/otp/request`, from('198.51.100.1'))).status, 204);
    }

    const refused = await fetch(`${base}/otp/request`, from('198.51.100.1'));
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), '900');
    assert.equal(((await refused.json()) as { code: string }).code, 'SIGN_IN_RATE_LIMITED');

    // A number change sends and checks a code too.
    for (const path of ['/me/phone', '/me/phone/code']) {
      assert.equal((await fetch(`${base}${path}`, from('198.51.100.1'))).status, 429, path);
    }

    // A second visitor behind the same proxy is not caught by the first one's limit.
    assert.equal((await fetch(`${base}/otp/request`, from('198.51.100.2'))).status, 204);

    assert.equal(
      (await fetch(`${base}/me`, { headers: { 'x-real-ip': '198.51.100.1' } })).status,
      204,
    );
  } finally {
    server.close();
    await once(server, 'close');
  }
});

const LOAD_TEST_KEY = 'k'.repeat(40);

async function serveWithLoadTestKey(key: string | undefined) {
  if (key === undefined) delete process.env.LOAD_TEST_KEY;
  else process.env.LOAD_TEST_KEY = key;

  const identity = Router();
  identity.get('/me', (_request, response) => {
    response.status(204).end();
  });
  identity.post('/otp/request', (_request, response) => {
    response.status(204).end();
  });
  const server = createApp(pino({ level: 'silent' }), identity).listen(0, '127.0.0.1');
  delete process.env.LOAD_TEST_KEY;
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  return {
    base: `http://127.0.0.1:${address.port}/v1/auth`,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

/** Statuses of `count` reads of /me from one address, with an optional key. */
async function readMe(base: string, count: number, key?: string) {
  const headers: Record<string, string> = { 'x-real-ip': '198.51.100.9' };
  if (key !== undefined) headers['x-load-test-key'] = key;
  const statuses = [];
  for (let i = 0; i < count; i += 1) statuses.push((await fetch(`${base}/me`, { headers })).status);
  return statuses;
}

test('a load test with the key set on the server is not held to the per-IP read limit', async () => {
  const server = await serveWithLoadTestKey(LOAD_TEST_KEY);
  try {
    const statuses = await readMe(server.base, 1510, LOAD_TEST_KEY);
    assert.ok(statuses.every((status) => status === 204));
  } finally {
    await server.close();
  }
});

test('a wrong key, or no key on the server, is limited like anybody else', async () => {
  const wrong = await serveWithLoadTestKey(LOAD_TEST_KEY);
  try {
    const statuses = await readMe(wrong.base, 1501, 'x'.repeat(40));
    assert.equal(statuses.at(-1), 429);
  } finally {
    await wrong.close();
  }

  // A short key is treated as unset: guessable is the same as public.
  const short = await serveWithLoadTestKey('short');
  try {
    assert.equal((await readMe(short.base, 1501, 'short')).at(-1), 429);
  } finally {
    await short.close();
  }

  const unset = await serveWithLoadTestKey(undefined);
  try {
    assert.equal((await readMe(unset.base, 1501, LOAD_TEST_KEY)).at(-1), 429);
  } finally {
    await unset.close();
  }
});

test('the key never lifts the sign-in limit', async () => {
  const server = await serveWithLoadTestKey(LOAD_TEST_KEY);
  try {
    const post = {
      method: 'POST',
      headers: { 'x-real-ip': '198.51.100.9', 'x-load-test-key': LOAD_TEST_KEY },
    };
    for (let i = 0; i < 160; i += 1) await fetch(`${server.base}/otp/request`, post);
    assert.equal((await fetch(`${server.base}/otp/request`, post)).status, 429);
  } finally {
    await server.close();
  }
});

test('one address may read far more than it may write, and the two are counted apart', async () => {
  const server = await serveWithLoadTestKey(undefined);
  try {
    // A carrier's whole neighbourhood browsing from one address.
    const reads = await readMe(server.base, 1000);
    assert.ok(reads.every((status) => status === 204));

    const post = { method: 'POST', headers: { 'x-real-ip': '198.51.100.9' } };
    const writes = [];
    for (let i = 0; i < 301; i += 1) writes.push((await fetch(`${server.base}/me`, post)).status);
    assert.equal(writes.at(-1), 429);
    assert.ok(writes.slice(0, 300).every((status) => status !== 429));

    // Writes running out does not stop reads.
    assert.equal((await readMe(server.base, 1)).at(-1), 204);
  } finally {
    await server.close();
  }
});
