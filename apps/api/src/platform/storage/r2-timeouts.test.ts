import assert from 'node:assert/strict';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';

import { S3Client } from '@aws-sdk/client-s3';

import { R2Blobs, r2ClientOptions } from './r2-blobs.js';

const CONFIG = { accountId: 'a', accessKeyId: 'k', secretAccessKey: 's', bucket: 'b' };
/** The web proxy gives up on a request after this long. */
const PROXY_LIMIT_MS = 30_000;
/** The production time limit, shortened so the test does not take that long. */
const SHORT_LIMIT_MS = 400;

/** R2Blobs with its production client options, pointed at a server of our own. */
async function against(t: TestContext, listener: RequestListener, silentMs?: number) {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const options = r2ClientOptions(CONFIG);
  const client = new S3Client({
    ...options,
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    forcePathStyle: true,
    requestHandler: { ...options.requestHandler, requestTimeout: SHORT_LIMIT_MS },
  });
  t.after(() => {
    client.destroy();
    server.closeAllConnections();
    server.close();
  });
  return new R2Blobs(CONFIG, client, silentMs);
}

test('a storage service that accepts a call and never answers fails it', async (t) => {
  let calls = 0;
  const blobs = await against(t, () => {
    calls += 1;
  });

  let timer: NodeJS.Timeout | undefined;
  const outcome = await Promise.race([
    blobs.get('listings/a.jpg').then(
      () => 'answered',
      (error: Error) => error.name,
    ),
    new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve('still waiting'), 5_000);
    }),
  ]);
  clearTimeout(timer);

  assert.equal(outcome, 'TimeoutError');
  assert.equal(calls, 2);
});

test('both attempts together fail before the web proxy gives up', () => {
  const { maxAttempts, requestHandler } = r2ClientOptions(CONFIG) as {
    maxAttempts?: number;
    requestHandler: { requestTimeout: number };
  };

  assert.ok((maxAttempts ?? 3) * requestHandler.requestTimeout < PROXY_LIMIT_MS);
});

test('a reader that pauses mid-file, as a video player does, is not cut off', async (t) => {
  const size = 8 * 1024 * 1024;
  const blobs = await against(t, (_request, response) => {
    response.writeHead(200, { 'content-length': size });
    response.end(Buffer.alloc(size));
  });

  const file = (await blobs.get('listings/a.mp4'))!;
  let read = 0;
  for await (const chunk of file.stream) {
    // Longer than the time limit on the answer.
    if (read === 0) await new Promise((resolve) => setTimeout(resolve, SHORT_LIMIT_MS * 3));
    read += (chunk as Buffer).length;
  }
  assert.equal(read, size);
});

test('a large file still on its way to storage is given longer than an answer is', async (t) => {
  let received = 0;
  const blobs = await against(t, (request, response) => {
    // Nothing is taken for longer than the time limit on a read.
    setTimeout(() => {
      request.on('data', (chunk: Buffer) => (received += chunk.length));
      request.on('end', () => response.writeHead(200).end());
    }, SHORT_LIMIT_MS * 3);
  });
  const video = Buffer.alloc(8 * 1024 * 1024);

  await blobs.put('listings/a.mp4', video, 'video/mp4');

  assert.ok(received >= video.length);
});

test('a write of a few bytes gets the short limit, not the one for a large file', async (t) => {
  const blobs = await against(t, () => {});

  const outcome = await Promise.race([
    blobs.put('erased-accounts/a', Buffer.from('2026-12-25'), 'text/plain').then(
      () => 'answered',
      (error: Error) => error.name,
    ),
    new Promise<string>((resolve) => setTimeout(() => resolve('still waiting'), 5_000).unref()),
  ]);

  assert.equal(outcome, 'TimeoutError');
});

test('the server gives up on a file it is reading when storage goes silent part-way', async (t) => {
  const blobs = await against(
    t,
    (request, response) => {
      if (request.url?.includes('list-type')) {
        response.writeHead(200, { 'content-type': 'application/xml' });
        response.end(
          '<ListBucketResult><Contents><Key>uploads/a.mp4.parts/00000</Key><Size>100</Size></Contents></ListBucketResult>',
        );
        return;
      }
      // Ten bytes of a hundred, and then nothing.
      response.writeHead(200, { 'content-length': 100 });
      response.write(Buffer.alloc(10));
    },
    SHORT_LIMIT_MS,
  );
  const reads = {
    head: () => blobs.headOfPieces('uploads/a.mp4', 12),
    range: () => blobs.readPieces('uploads/a.mp4', 0, 100),
    join: () => blobs.finishPieces('uploads/a.mp4', 'listings/a.mp4', 'video/mp4', true),
  };

  for (const [name, read] of Object.entries(reads)) {
    let timer: NodeJS.Timeout | undefined;
    const outcome = await Promise.race([
      read().then(
        () => 'answered',
        () => 'failed',
      ),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve('still waiting'), 5_000);
      }),
    ]);
    clearTimeout(timer);
    assert.equal(outcome, 'failed', name);
  }
});
