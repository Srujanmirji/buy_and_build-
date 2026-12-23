import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { Readable } from 'node:stream';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';

import express, { type RequestHandler } from 'express';
import pino from 'pino';

import { createErrorHandler } from './error.middleware.js';
import { sendStream } from './send-stream.js';

async function serve(route: RequestHandler, logLines: string[] = []) {
  const app = express();
  app.get('/file', route);
  app.use(createErrorHandler(pino({}, { write: (line: string) => void logLines.push(line) })));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  return {
    url: `http://127.0.0.1:${address.port}/file`,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
}

/** A download that never ends by itself, as a large video looks to a visitor who leaves. */
const endless = () =>
  new Readable({
    read() {
      this.push(Buffer.alloc(64 * 1024));
    },
  });

test('a visitor leaving mid-download closes the storage read', { timeout: 10_000 }, async () => {
  const stream = endless();
  const closed = new Promise((resolve) => stream.once('close', resolve));
  const logLines: string[] = [];
  const server = await serve((_request, response) => sendStream(stream, response), logLines);
  try {
    const request = get(server.url);
    request.on('error', () => {});
    const [reply] = await once(request, 'response');
    await once(reply, 'data');
    request.destroy();

    await closed;
    assert.equal(stream.destroyed, true);
    assert.deepEqual(logLines, [], 'a visitor leaving is not an error');
  } finally {
    await server.close();
  }
});

test('a visitor leaving before storage answers closes the storage read', { timeout: 10_000 }, async () => {
  const stream = endless();
  const closed = new Promise((resolve) => stream.once('close', resolve));
  let hasArrived = () => {};
  const arrived = new Promise<void>((resolve) => {
    hasArrived = resolve;
  });
  const server = await serve(async (_request, response) => {
    const left = once(response, 'close');
    hasArrived();
    await left;
    // Storage answers only now.
    await sendStream(stream, response);
  });
  try {
    const request = get(server.url);
    request.on('error', () => {});
    await arrived;
    request.destroy();

    await closed;
    assert.equal(stream.destroyed, true);
  } finally {
    await server.close();
  }
});

test('a whole download arrives, and a storage failure part-way is logged', { timeout: 10_000 }, async () => {
  const bytes = Buffer.alloc(300_000, 7);
  const whole = await serve((_request, response) => sendStream(Readable.from([bytes]), response));
  try {
    assert.deepEqual(Buffer.from(await (await fetch(whole.url)).arrayBuffer()), bytes);
  } finally {
    await whole.close();
  }

  const logLines: string[] = [];
  const broken = await serve((_request, response) => {
    let isFirst = true;
    const stream = new Readable({
      read() {
        if (isFirst) this.push(Buffer.alloc(1000));
        else setTimeout(() => this.destroy(new Error('storage hung up')), 20);
        isFirst = false;
      },
    });
    return sendStream(stream, response);
  }, logLines);
  try {
    await assert.rejects(async () => (await fetch(broken.url)).arrayBuffer());
    // The visitor sees the cut before the server writes its log line.
    while (logLines.length === 0) await setImmediate();
    assert.match(logLines.join(''), /storage hung up/);
  } finally {
    await broken.close();
  }
});

test('a file storage cuts off part-way without an error is logged', { timeout: 10_000 }, async () => {
  const logLines: string[] = [];
  const server = await serve((_request, response) => {
    let isFirst = true;
    const stream = new Readable({
      read() {
        if (isFirst) this.push(Buffer.alloc(1000));
        else setTimeout(() => this.destroy(), 20);
        isFirst = false;
      },
    });
    return sendStream(stream, response);
  }, logLines);
  try {
    await assert.rejects(async () => (await fetch(server.url)).arrayBuffer());
    const deadline = Date.now() + 2000;
    while (logLines.length === 0 && Date.now() < deadline) await setImmediate();
    assert.match(logLines.join(''), /response failed part-way/);
  } finally {
    await server.close();
  }
});

test('a visitor leaving once storage has sent everything is not an error', { timeout: 10_000 }, async () => {
  const logLines: string[] = [];
  // More than the sockets buffer, so the answer is still going out when storage is done.
  const stream = Readable.from([Buffer.alloc(32 * 1024 * 1024)]);
  const storageDone = once(stream, 'close');
  let hasSettled = () => {};
  const settled = new Promise<void>((resolve) => {
    hasSettled = resolve;
  });
  const server = await serve(async (_request, response) => {
    await sendStream(stream, response).finally(hasSettled);
  }, logLines);
  try {
    const request = get(server.url);
    request.on('error', () => {});
    const [reply] = await once(request, 'response');
    reply.on('error', () => {});
    await storageDone;
    request.destroy();
    await settled;
    await setImmediate();
    assert.deepEqual(logLines, []);
  } finally {
    await server.close();
  }
});
