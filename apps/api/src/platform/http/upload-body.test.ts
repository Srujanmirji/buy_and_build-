import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { brotliCompressSync, gzipSync } from 'node:zlib';

import express, { type Router } from 'express';
import { pino } from 'pino';

import { createAdsRouter } from '../../modules/ads/ads.routes.js';
import { createBulkProductsRouter } from '../../modules/catalogue/bulk-products.routes.js';
import { createListingDocumentsRouter } from '../../modules/estate/documents/listing-documents.routes.js';
import { createListingPhotosRouter } from '../../modules/estate/photos/listing-photos.routes.js';
import { createListingVideoRouter } from '../../modules/estate/photos/listing-video.routes.js';
import { createProjectsRouter } from '../../modules/estate/projects/projects.routes.js';
import { createAgentApplicationsRouter } from '../../modules/referral/agent-applications.routes.js';
import { createSellerRouter } from '../../modules/seller/seller.routes.js';
import { createServicesRouter } from '../../modules/trades/work/services.routes.js';
import { UnauthorizedError } from './app-error.js';
import { createErrorHandler } from './error.middleware.js';
import { UPLOADS_PER_ACCOUNT, uploadBody } from './upload-body.js';

const ID = '11111111-1111-4111-8111-111111111111';
/** Long enough for a loaded machine, short enough that a hang is a failure. */
const ANSWER_WITHIN_MS = 3_000;

async function listen(t: TestContext, router: Router) {
  const app = express();
  app.use(router);
  app.use(createErrorHandler(pino({ level: 'silent' })));
  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once('listening', resolve));
  return (server.address() as AddressInfo).port;
}

/** Sends the headers and the first bytes of a body; `finish` sends the rest. */
function startUpload(port: number, method: string, path: string, type: string, token?: string) {
  const sent = httpRequest({
    port,
    method,
    path,
    headers: {
      'content-type': type,
      'content-length': '1000',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  sent.on('error', () => {});
  const answer = new Promise<IncomingMessage>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`no answer within ${ANSWER_WITHIN_MS}ms: the body is read first`)),
      ANSWER_WITHIN_MS,
    );
    sent.once('response', (response) => {
      clearTimeout(timer);
      response.resume();
      resolve(response);
    });
  });
  answer.catch(() => {});
  sent.write(Buffer.alloc(10));
  return {
    answer,
    send: (bytes: number) => sent.write(Buffer.alloc(bytes)),
    end: (bytes: number) => sent.end(Buffer.alloc(bytes)),
    finish: () => sent.end(Buffer.alloc(990)),
    abort: () => sent.destroy(),
  };
}

const refuse = async () => {
  throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
};
const identity = {
  requireUser: refuse,
  requireAdmin: refuse,
  requireVerifier: refuse,
  requireStaffRole: refuse,
} as never;
/** A service no request may reach. */
const unreachable = new Proxy({}, { get: () => () => assert.fail('reached a service') }) as never;

const services = () => createServicesRouter(unreachable, identity, unreachable, unreachable);
const IMAGE = 'image/jpeg';

/** Every upload route: PRA-BE-001 names each file. */
const UPLOADS: Array<[string, () => Router, string, string, string?]> = [
  [
    'listing photo',
    () => createListingPhotosRouter(unreachable, identity),
    'POST',
    `/${ID}/photos`,
  ],
  [
    'video piece',
    () => createListingVideoRouter(unreachable, identity),
    'PUT',
    `/${ID}/video/uploads/${ID}/pieces/0`,
    'application/octet-stream',
  ],
  [
    'listing document',
    () => createListingDocumentsRouter(unreachable, identity),
    'PUT',
    `/${ID}/documents/ownership_proof`,
  ],
  ['project image', () => createProjectsRouter(unreachable, identity), 'POST', `/${ID}/media`],
  [
    'seller document',
    () => createSellerRouter(unreachable, identity),
    'PUT',
    '/applications/documents/pan',
  ],
  [
    'agent document',
    () => createAgentApplicationsRouter(unreachable, identity, unreachable),
    'PUT',
    '/documents/pan',
  ],
  ['service attachment', services, 'PUT', `/requests/${ID}/attachment`],
  ['portfolio image', services, 'PUT', `/portfolio/${ID}/image`],
  ['verification file', services, 'PUT', `/providers/${ID}/checks/identity`],
  ['ad image', () => createAdsRouter(unreachable, identity), 'PUT', `/admin/${ID}/image`],
  [
    'product photo',
    () => createBulkProductsRouter(unreachable, unreachable, identity, unreachable),
    'POST',
    '/admin/products/photos?codes=a',
  ],
];

for (const [name, router, method, path, type = IMAGE] of UPLOADS) {
  test(`${name}: no session is refused before the body has arrived`, async (t) => {
    const port = await listen(t, router());
    const upload = startUpload(port, method, path, type);
    assert.equal((await upload.answer).statusCode, 401);
    upload.finish();
  });
}

test('a whole 8MB file sent with no session still gets the refusal back', async (t) => {
  const port = await listen(t, createListingPhotosRouter(unreachable, identity));

  const response = await fetch(`http://127.0.0.1:${port}/${ID}/photos`, {
    method: 'POST',
    headers: { 'content-type': IMAGE },
    body: Buffer.alloc(8 * 1024 * 1024),
    signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
  });

  assert.equal(response.status, 401);
  assert.equal(((await response.json()) as { code: string }).code, 'UNAUTHENTICATED');
});

/** One upload route that admits the bearer token as the account id. */
function openRoute(stallMs?: number) {
  const router = express.Router();
  router.put(
    '/file',
    uploadBody(async (request) => ({ id: request.get('authorization')! }), {
      type: IMAGE,
      limit: '8mb',
      stallMs,
    }),
    (request, response) => {
      response.status(Buffer.isBuffer(request.body) ? 204 : 400).end();
    },
  );
  return router;
}

test('a compressed file is refused: the limit is on the bytes sent', async (t) => {
  const port = await listen(t, openRoute());
  const send = (headers: Record<string, string>, body: Buffer) =>
    fetch(`http://127.0.0.1:${port}/file`, {
      method: 'PUT',
      headers: { 'content-type': IMAGE, authorization: 'compressed', ...headers },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });

  const picture = Buffer.alloc(1000, 1);
  assert.equal((await send({}, picture)).status, 204);
  for (const [encoding, body] of [
    ['gzip', gzipSync(picture)],
    ['br', brotliCompressSync(picture)],
  ] as const) {
    const refused = await send({ 'content-encoding': encoding }, body);
    assert.equal(refused.status, 400);
    assert.equal(((await refused.json()) as { code: string }).code, 'INVALID_REQUEST');
  }
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

test('one account may have only so many uploads being read; a finished or dropped one frees its place', async (t) => {
  const port = await listen(t, openRoute());
  const put = () => startUpload(port, 'PUT', '/file', IMAGE, 'asha');

  const held = Array.from({ length: UPLOADS_PER_ACCOUNT }, put);
  await settle();

  const over = put();
  const refused = await over.answer;
  assert.equal(refused.statusCode, 503);
  assert.equal(refused.headers['retry-after'], '5');
  over.abort();

  // Another account is not held up by this one.
  const other = startUpload(port, 'PUT', '/file', IMAGE, 'ravi');
  other.finish();
  assert.equal((await other.answer).statusCode, 204);

  // Dropped part-way, and finished: both give their place back.
  held[0]!.abort();
  held[1]!.finish();
  assert.equal((await held[1]!.answer).statusCode, 204);
  await settle();
  for (const next of [put(), put()]) {
    next.finish();
    assert.equal((await next.answer).statusCode, 204);
  }
  for (const rest of held.slice(2)) rest.abort();
  await settle();
});

test('a process reads only so many uploads at once, whoever sends them', async (t) => {
  const port = await listen(t, openRoute());
  const held: Array<ReturnType<typeof startUpload>> = [];
  let refused: number | undefined;
  for (let account = 0; account < 200 && refused === undefined; account += 1) {
    const upload = startUpload(port, 'PUT', '/file', IMAGE, `account-${account}`);
    held.push(upload);
    let status: number | undefined;
    void upload.answer.then((response) => (status = response.statusCode)).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 10));
    refused = status;
  }
  assert.equal(refused, 503);
  for (const upload of held) upload.abort();
  await settle();
});

test('an upload that stops sending is dropped, and frees its place', async (t) => {
  const port = await listen(t, openRoute(200));
  const put = () => startUpload(port, 'PUT', '/file', IMAGE, 'asha');
  const stalled = Array.from({ length: UPLOADS_PER_ACCOUNT }, put);

  for (const { answer } of stalled) {
    const response = await answer;
    assert.equal(response.statusCode, 408);
    assert.equal(response.headers.connection, 'close');
  }
  await settle();

  // Every place is back, and none was given back twice.
  const next = Array.from({ length: UPLOADS_PER_ACCOUNT }, put);
  await settle();
  const over = put();
  assert.equal((await over.answer).statusCode, 503);
  over.abort();
  for (const upload of next) upload.finish();
  for (const { answer } of next) assert.equal((await answer).statusCode, 204);
});

test('a slow upload that keeps sending is not dropped, nor a route that is slow to answer', async (t) => {
  const router = express.Router();
  router.use(openRoute(500));
  const slow = express.Router();
  slow.put(
    '/slow',
    uploadBody(async () => ({ id: 'ravi' }), { type: IMAGE, limit: '8mb', stallMs: 500 }),
    (_request, response) => void setTimeout(() => response.status(204).end(), 800),
  );
  router.use(slow);
  const port = await listen(t, router);

  const dripping = startUpload(port, 'PUT', '/file', IMAGE, 'asha');
  for (let sent = 0; sent < 8; sent += 1) {
    await settle();
    dripping.send(10);
  }
  // 10 to start with, 80 since, and the rest.
  dripping.end(910);
  assert.equal((await dripping.answer).statusCode, 204);

  const waiting = startUpload(port, 'PUT', '/slow', IMAGE, 'ravi');
  waiting.finish();
  assert.equal((await waiting.answer).statusCode, 204);
});

test('a file whose sender has gone by the time it is whole does not reach the route', async (t) => {
  let reached = 0;
  const router = express.Router();
  router.put(
    '/file',
    uploadBody(async () => ({ id: 'asha' }), { type: IMAGE, limit: '8mb' }),
    (_request, response) => {
      reached += 1;
      response.status(204).end();
    },
  );
  const port = await listen(t, router);
  const head = `PUT /file HTTP/1.1\r\nhost: localhost\r\ncontent-type: ${IMAGE}\r\ncontent-length: 1000\r\n\r\n`;

  const gone = connect(port, 'localhost');
  gone.end(Buffer.concat([Buffer.from(head), Buffer.alloc(1000)]));
  gone.resume();
  await once(gone, 'close');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(reached, 0);

  const stays = startUpload(port, 'PUT', '/file', IMAGE, 'asha');
  stays.finish();
  assert.equal((await stays.answer).statusCode, 204);
  assert.equal(reached, 1);
});
