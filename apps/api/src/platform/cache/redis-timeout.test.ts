import assert from 'node:assert/strict';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import test from 'node:test';

import { pino } from 'pino';

import { connectRedis } from './response-cache.js';

/** A Redis that answers the connection checks, then goes silent on reads: connected, never replying. */
async function frozenRedis() {
  const sockets = new Set<Socket>();
  const info = '# Server\r\nredis_version:7.4.0\r\n';
  const infoReply = ['$', info.length, '\r\n', info, '\r\n'].join('');
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    let isSilent = false;
    socket.on('data', (data) => {
      // One command per array header; everything pipelined is answered in order, so nothing after a GET may be.
      for (const command of data.toString().split(/(?=^\*\d+\r\n)/m)) {
        isSilent ||= /\r\nget\r\n/i.test(command);
        if (!isSilent) socket.write(/\r\ninfo\r\n/i.test(command) ? infoReply : '+OK\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `redis://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      for (const socket of sockets) socket.destroy();
      server.close();
    },
  };
}

test('a Redis that stays silent fails the read quickly, so the request can go to the database', async (t) => {
  const server = await frozenRedis();
  const redis = connectRedis(server.url, pino({ level: 'silent' }));
  t.after(() => {
    redis.disconnect();
    server.close();
  });
  await new Promise((resolve) => redis.once('ready', resolve));

  let timer: NodeJS.Timeout | undefined;
  const outcome = await Promise.race([
    redis.get('http:v2:/v1/listings/search').then(
      () => 'answered',
      (error: Error) => error.message,
    ),
    new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve('still waiting'), 3_000);
    }),
  ]);
  clearTimeout(timer);

  assert.equal(outcome, 'Command timed out');
});
