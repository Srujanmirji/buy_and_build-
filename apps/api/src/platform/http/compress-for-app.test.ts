import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get, type IncomingHttpHeaders } from 'node:http';
import test from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';

const LIST = { items: Array.from({ length: 200 }, (_, id) => ({ id, name: 'Cement, 50 kg bag' })) };
const WHOLE = JSON.stringify(LIST);
const APP = { 'x-app-platform': 'android', 'x-app-version': '1.0.0' };

/** What comes over the wire: `fetch` would unpack it and hide what was sent. */
async function read(path: string, headers: Record<string, string>) {
  const router = Router();
  router.get('/list', (_request, response) => void response.json(LIST));
  router.get('/short', (_request, response) => void response.json({ ok: true }));
  router.get(
    '/photo',
    (_request, response) => void response.type('image/webp').send(Buffer.alloc(5000)),
  );
  const server = createApp(pino({ level: 'silent' }), router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    return await new Promise<{ headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      get(
        { host: '127.0.0.1', port: address.port, path: `/v1/auth${path}`, headers },
        (response) => {
          const parts: Buffer[] = [];
          response.on('data', (part: Buffer) => parts.push(part));
          response.on('end', () =>
            resolve({ headers: response.headers, body: Buffer.concat(parts) }),
          );
        },
      ).on('error', reject);
    });
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('a list is sent to the app compressed, and unpacks to the same list', async () => {
  const brotli = await read('/list', { ...APP, 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(brotli.headers['content-encoding'], 'br');
  assert.equal(brotliDecompressSync(brotli.body).toString(), WHOLE);
  assert(brotli.body.length < WHOLE.length / 5);

  const gzip = await read('/list', { ...APP, 'x-app-platform': 'ios', 'accept-encoding': 'gzip' });
  assert.equal(gzip.headers['content-encoding'], 'gzip');
  assert.equal(gunzipSync(gzip.body).toString(), WHOLE);
  // Added as the headers go out, which compression also waits for.
  assert.match(String(gzip.headers['server-timing']), /^app;dur=/);
});

test('the website is sent the answer whole, whatever it accepts: it compresses for the browser itself', async () => {
  const { headers, body } = await read('/list', { 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(headers['content-encoding'], undefined);
  assert.equal(headers['content-length'], String(WHOLE.length));
  assert.equal(body.toString(), WHOLE);
});

test('the app is sent whole what it cannot unpack, what is short, and photos', async () => {
  const accepts = { 'accept-encoding': 'gzip, br' };
  for (const [path, headers] of [
    ['/list', APP],
    ['/short', { ...APP, ...accepts }],
    ['/photo', { ...APP, ...accepts }],
  ] as const) {
    assert.equal((await read(path, headers)).headers['content-encoding'], undefined, path);
  }
});
