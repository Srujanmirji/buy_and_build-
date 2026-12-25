import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

/**
 * The production start command, as Railway runs it: server.ts with more than
 * one process and NODE_ENV=production.
 */

const AUTH_OK = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0]);
const READY = Buffer.from([0x5a, 0, 0, 0, 5, 0x49]);
const EMPTY_QUERY = Buffer.from([0x49, 0, 0, 0, 4]);

/** Just enough of Postgres to answer the start-up `select 1`; anything more is hung up on. */
function fakePostgres() {
  let isUp = false;
  const server = createServer((socket: Socket) => {
    let hasStarted = false;
    socket.on('error', () => socket.destroy());
    socket.on('data', (data) => {
      if (!isUp) return void socket.destroy();
      if (!hasStarted) {
        hasStarted = true;
        socket.write(Buffer.concat([AUTH_OK, READY]));
      } else if (data[0] === 0x51) socket.write(Buffer.concat([EMPTY_QUERY, READY]));
      else socket.destroy();
    });
  });
  return { server, start: () => (isUp = true) };
}

async function freePort(): Promise<number> {
  const probe = createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

async function until(isTrue: () => boolean, what: () => string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (!isTrue()) {
    assert.ok(Date.now() < deadline, `timed out waiting: ${what()}`);
    await sleep(50);
  }
}

test('the API serves only once Postgres answers, and a stop lets open requests finish', async () => {
  const postgres = fakePostgres();
  postgres.server.listen(0, '127.0.0.1');
  await once(postgres.server, 'listening');
  const databasePort = (postgres.server.address() as AddressInfo).port;
  const storageRoot = await mkdtemp(path.join(tmpdir(), 'bnb-start-'));
  const port = await freePort();
  const api = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    // Only these: nothing from the developer's shell reaches a production-mode API.
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: `postgres://test@127.0.0.1:${databasePort}/test`,
      STORAGE_ROOT: storageRoot,
      WEB_CONCURRENCY: '2',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = once(api, 'exit');
  let output = '';
  for (const stream of [api.stdout, api.stderr]) stream.on('data', (part) => (output += part));
  const count = (text: string) => output.split(text).length - 1;

  try {
    await until(
      () => count('waiting for the database') >= 2,
      () => `both processes to wait for the database\n${output}`,
    );
    await assert.rejects(fetch(`http://127.0.0.1:${port}/live`), 'no traffic before the database');

    postgres.start();
    await until(
      () => count('API listening') >= 2,
      () => `both processes to listen\n${output}`,
    );
    assert.equal((await fetch(`http://127.0.0.1:${port}/live`)).status, 200);

    // A request whose body is still arriving, like an upload on a slow phone.
    const slow = request({
      port,
      host: '127.0.0.1',
      method: 'POST',
      path: '/v1/not-a-route',
      headers: { 'content-type': 'application/json', 'content-length': '2' },
    });
    const answered = once(slow, 'response');
    answered.catch(() => undefined); // awaited below; a cut connection fails there
    slow.write('{');
    await sleep(300);
    api.kill('SIGTERM');
    await sleep(1_000);
    assert.equal(api.exitCode, null, 'the main process must outlive the open request');

    slow.end('}');
    const [response] = await answered;
    assert.equal(response.statusCode, 404);
    response.resume();
    await once(response, 'end');
    const [code] = await exited;
    assert.equal(code, 0, output);
  } finally {
    api.kill('SIGKILL');
    postgres.server.close();
    await rm(storageRoot, { recursive: true, force: true });
  }
});

test('when every copy dies at once, more are started, and a lasting fault ends in a failure code', async () => {
  // No DATABASE_URL: every copy exits as it starts.
  const api = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { PATH: process.env.PATH, NODE_ENV: 'production', WEB_CONCURRENCY: '2' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  for (const stream of [api.stdout, api.stderr]) stream.on('data', (part) => (output += part));

  try {
    // 'close', not 'exit': all of the output has arrived by then.
    const [code] = await once(api, 'close', { signal: AbortSignal.timeout(60_000) });

    // Railway restarts the replica on a failure code only (restartPolicyType ON_FAILURE).
    assert.equal(code, 1, output);
    assert.match(output, /API process \d+ exited \(1\); 3 in the last minute/);
    assert.match(output, /API processes keep crashing/);
  } finally {
    api.kill('SIGKILL');
  }
});
