// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { loader } from './api-proxy';

const ETAG = 'W/"abc"';
let server: Server;

// A real server and the real fetch: what fetch adds on the way out is the point.
beforeAll(async () => {
  server = createServer((request, response) => {
    // As Express decides it: `no-cache` asks for the whole answer.
    const isFresh =
      request.headers['if-none-match'] === ETAG &&
      !request.headers['cache-control']?.includes('no-cache');
    response.writeHead(isFresh ? 304 : 200, { etag: ETAG });
    response.end(isFresh ? undefined : '{"items":[]}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  vi.stubEnv('SSR', true);
  vi.stubEnv('API_ORIGIN', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});

const read = (headers: Record<string, string>) =>
  loader({
    request: new Request('https://app.example/v1/listings/search', { headers }),
    params: {},
    context: {},
  } as Parameters<typeof loader>[0]);

test('an unchanged public read is answered 304 with no body', async () => {
  const response = await read({ 'if-none-match': ETAG });

  expect(response.status).toBe(304);
  expect(response.body).toBeNull();
  expect(response.headers.get('etag')).toBe(ETAG);
});

test('a read with a sign-in is answered in full', async () => {
  const response = await read({ 'if-none-match': ETAG, cookie: 'sid=1' });

  expect(response.status).toBe(200);
});
