// @vitest-environment node
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { sendWithStaticFiles, serverExpress } from '../lib/static-files';

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;

const express = serverExpress();
const original = express.static;
const folder = mkdtempSync(join(tmpdir(), 'static-files-'));
writeFileSync(join(folder, 'theme.js'), '// theme');
afterAll(() => {
  express.static = original;
  rmSync(folder, { recursive: true });
});

/** One file, through the handler react-router-serve itself makes with these options. */
async function headersFor(options?: Parameters<typeof express.static>[1]) {
  const handler = express.static(folder, options) as Middleware;
  const server = createServer((request, response) =>
    handler(request, response, () => response.end()),
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/theme.js`);
    await response.text();
    return response.headers;
  } finally {
    server.close();
  }
}

beforeEach(() => {
  express.static = original;
  sendWithStaticFiles({ 'X-Content-Type-Options': 'nosniff' });
});

it('lets a browser keep a file whose name never changes for a day', async () => {
  // The server gives no options for the files outside /assets.
  expect((await headersFor()).get('cache-control')).toBe('public, max-age=86400');
});

it('sends the given headers with each file, and keeps what the server asked for', async () => {
  const headers = await headersFor({ immutable: true, maxAge: '1y' });

  expect(headers.get('x-content-type-options')).toBe('nosniff');
  expect(headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
});
