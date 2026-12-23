import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';

import { Pool } from 'pg';
import pino from 'pino';

import { logLostConnections } from './lost-connections.js';

test('a dropped connection, idle or in use, is logged and does not stop the process', () => {
  const lines: string[] = [];
  const logger = pino({}, { write: (line: string) => lines.push(line) });
  const pool = new Pool();
  const client = new EventEmitter();
  logLostConnections(pool, logger);
  pool.emit('connect', client as never);

  // pg-pool hangs the client, with its connection settings, on an idle one's error.
  const lost = Object.assign(new Error('terminating connection'), {
    code: '57P01',
    client: { host: 'db.example' },
  });
  assert.doesNotThrow(() => pool.emit('error', lost, client as never));
  assert.doesNotThrow(() => client.emit('error', lost));

  assert.equal(lines.length, 2);
  for (const line of lines) {
    assert.match(line, /terminating connection/);
    assert.match(line, /57P01/);
    assert.doesNotMatch(line, /db\.example/);
  }
});
