import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express from 'express';

import { ipLimit } from './ip-limit.js';

/** Two visitors behind the same proxy must not share one bucket. */
test('each visitor address gets its own allowance', async (t) => {
  const app = express();
  app.post('/enquiry', ipLimit(60_000, 2, 'ENQUIRY_LIMIT'), (_request, response) => {
    response.sendStatus(204);
  });
  app.use(
    (
      _error: unknown,
      _request: express.Request,
      response: express.Response,
      _next: express.NextFunction,
    ) => {
      response.sendStatus(429);
    },
  );
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const send = (ip: string) =>
    fetch(`http://127.0.0.1:${port}/enquiry`, {
      method: 'POST',
      headers: { 'X-Real-IP': ip },
    }).then((response) => response.status);

  assert.deepEqual(
    [await send('203.0.113.1'), await send('203.0.113.1'), await send('203.0.113.1')],
    [204, 204, 429],
  );
  assert.equal(await send('203.0.113.2'), 204, 'a second visitor is not refused for the first');
});
