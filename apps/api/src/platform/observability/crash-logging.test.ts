import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import test from 'node:test';

import express from 'express';
import pino from 'pino';

import { logCrashes, maskPersonal, withVersion } from './crash-logging.js';
import { serializeError } from './error-serializer.js';
import { createObservabilityRouter } from './observability.routes.js';

const capture = () => {
  const lines: string[] = [];
  const logger = pino(
    { serializers: { err: serializeError } },
    { write: (line: string) => void lines.push(line) },
  );
  return { lines, logger };
};

test('long numbers and email addresses are replaced; places in a stack are kept', () => {
  assert.equal(
    maskPersonal('call +91 98450 12345 or asha.rao+1@example.co.in at /u/asha%40example.com'),
    'call +[number] or [email] at /u/[email]',
  );
  for (const typed of ['98450%2012345', '98450+12345', '98450.12345', '98450)12345'])
    assert.equal(maskPersonal(`/search?q=${typed}`), '/search?q=[number]');
  assert.equal(maskPersonal('(98450)12345'), '([number]');
  const agent = 'Chrome/120.0.6099.129 Safari/537.36';
  assert.equal(maskPersonal(agent), agent);
  const frame = 'at open (https://example.com/assets/node_modules/@scope/pkg@1.2.3/a.js:1:234567)';
  assert.equal(maskPersonal(frame), frame);
});

test('every text in a crash report is masked before it is logged', async () => {
  const { lines, logger } = capture();
  const app = express().use(express.json()).use(createObservabilityRouter(logger));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const text = 'for 9845012345 asha@example.com';
    const response = await fetch(`http://127.0.0.1:${address.port}/client-errors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': text },
      body: JSON.stringify({
        message: text,
        stack: text,
        path: `/u/${text}`,
        componentStack: text,
      }),
    });
    assert.equal(response.status, 204);
  } finally {
    server.close();
    await once(server, 'close');
  }

  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0]!, /9845012345|asha@/);
  assert.equal(lines[0]!.match(/\[number\] \[email\]/g)?.length, 5);
});

test('lines and website reports name the version that was running', async () => {
  const { lines, logger } = capture();
  const versioned = withVersion(logger, { RAILWAY_GIT_COMMIT_SHA: 'abc1234def567890' });
  const app = express().use(express.json()).use(createObservabilityRouter(versioned));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    for (const sent of ['0123456789ab', 'not a commit'])
      await fetch(`http://127.0.0.1:${address.port}/client-errors`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-web-version': sent },
        body: JSON.stringify({ message: 'broke', path: '/' }),
      });
  } finally {
    server.close();
    await once(server, 'close');
  }

  const [first, second] = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  assert.equal(first!.version, 'abc1234def56');
  assert.equal(first!.webVersion, '0123456789ab');
  assert.equal(second!.webVersion, undefined);
});

for (const [event, reason] of [
  [
    'uncaughtException',
    new Error('no row for 9845012345', { cause: new Error('asha@example.com') }),
  ],
  ['unhandledRejection', 'no row for 9845012345 asha@example.com'],
] as const) {
  test(`${event}: one masked line, then one failing exit`, () => {
    const { lines, logger } = capture();
    const events = new EventEmitter();
    const exits: number[] = [];
    logCrashes(logger, events, (code) => exits.push(code));

    events.emit(event, reason);
    events.emit(event, reason);

    assert.equal(lines.length, 1);
    assert.match(lines[0]!, /no row for \[number\]/);
    assert.doesNotMatch(lines[0]!, /9845012345|asha@/);
    assert.equal(exits[0], 1);
  });
}
