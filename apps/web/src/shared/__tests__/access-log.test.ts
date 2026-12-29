// @vitest-environment node
import { once } from 'node:events';
import { createServer, get, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import { afterEach, expect, it } from 'vitest';

import { requestLogger, writeAccessLogAsJson } from '../lib/access-log';

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;

let close: (() => void) | undefined;
afterEach(() => close?.());

/** One request through the logger react-router-serve itself uses, set up as that server does it. */
async function lineFor(url: string, answer: (response: ServerResponse) => void) {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  writeAccessLogAsJson();
  const log = requestLogger()('tiny', { stream }) as Middleware;
  const server = createServer((request, response) =>
    log(request, response, () => answer(response)),
  );
  server.listen(0, '127.0.0.1');
  close = () => server.close();
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  await new Promise<void>((resolve) => {
    get(`http://127.0.0.1:${port}${url}`, (response) => response.resume().on('end', resolve));
  });
  await expect.poll(() => lines.length).toBe(1);
  return lines[0]!;
}

it('logs a request as one JSON line, with its path and never what was typed after it', async () => {
  const line = await lineFor('/v1/admin/users?q=Asha%20Rao&page=2', (response) => {
    response.setHeader('x-request-id', 'req-1');
    response.statusCode = 201;
    response.end('ok');
  });

  expect(line.endsWith('\n')).toBe(true);
  expect(line).not.toContain('Asha');
  expect(JSON.parse(line)).toEqual({
    level: 30,
    time: expect.any(Number),
    msg: 'request completed',
    requestId: 'req-1',
    method: 'GET',
    path: '/v1/admin/users',
    statusCode: 201,
    durationMs: expect.any(Number),
  });
});
