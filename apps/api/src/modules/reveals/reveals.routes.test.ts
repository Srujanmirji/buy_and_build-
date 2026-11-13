import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { createRevealsRouter } from './reveals.routes.js';

/** What the lead update accepts from the wire, before anything reaches the service. */
async function patchLead(body: unknown) {
  const calls: unknown[] = [];
  const service = { setLeadStatus: async (...args: unknown[]) => void calls.push(args) };
  const identity = { requireUser: async () => ({ id: 'owner' }) };
  const routers = Array<undefined>(9).fill(undefined);
  const server = createApp(
    pino({ level: 'silent' }),
    ...routers,
    createRevealsRouter(service as never, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/contact-reveals/received/lead-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, calls };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('a status, a note, or both are passed on', async () => {
  assert.deepEqual((await patchLead({ status: 'called', note: 'Call at 6' })).calls, [
    ['owner', 'lead-1', { status: 'called', note: 'Call at 6' }],
  ]);
  assert.equal((await patchLead({ note: '' })).status, 204);
});

test('an empty body, an unknown status or a note over 500 characters is refused', async () => {
  for (const body of [{}, { status: 'visit_done' }, { note: 'x'.repeat(501) }]) {
    const { status, calls } = await patchLead(body);
    assert.equal(status, 400, JSON.stringify(body));
    assert.deepEqual(calls, []);
  }
});
