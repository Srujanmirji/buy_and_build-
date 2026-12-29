import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import {
  EXPO_PUSH_URL,
  MAX_MESSAGES_PER_REQUEST,
  sendPushes,
  type PushMessage,
} from './push-sender.js';
import { PushRepository } from './push.repository.js';
import { PushService, startPushSweeper } from './push.service.js';

/**
 * Sending the inbox as Expo pushes (N2), against the real migrations, with
 * Expo's endpoint mocked: which rows are claimed, what is sent, and how each
 * row ends.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const token = (n: number | string) => `ExponentPushToken[device-${n}]`;

type Ticket =
  { status: 'ok'; id: string } | { status: 'error'; message: string; details?: { error?: string } };
const ok = (): Ticket => ({ status: 'ok', id: 'ticket' });
const error = (code: string): Ticket => ({
  status: 'error',
  message: code,
  details: { error: code },
});

/** Answers every request with tickets from `answer`, recording what was sent. */
function expo(answer: (messages: PushMessage[]) => Ticket[] | Response | Error) {
  const requests: PushMessage[][] = [];
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    const messages = JSON.parse(String(init?.body)) as PushMessage[];
    requests.push(messages);
    const result = answer(messages);
    if (result instanceof Error) throw result;
    if (result instanceof Response) return result;
    return new Response(JSON.stringify({ data: result }), { status: 200 });
  };
  return { fetch: fetch as typeof globalThis.fetch, requests };
}

function quietLogger() {
  const lines: { level: string; detail: Record<string, unknown>; message: string }[] = [];
  const log = (level: string) => (detail: Record<string, unknown>, message: string) =>
    void lines.push({ level, detail, message });
  return { logger: { info: log('info'), warn: log('warn'), error: log('error') }, lines };
}

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  let phone = 9845070000;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;
  const device = (userId: string, n: number | string) =>
    pg.query(
      `insert into notifications.devices (token, user_id, platform) values ($1, $2, 'android')`,
      [token(n), userId],
    );
  /** A notification, optionally aged and already attempted. */
  const notify = async (
    userId: string,
    options: {
      minutesOld?: number;
      status?: string;
      attempts?: number;
      touchedMinutesAgo?: number;
    } = {},
  ) =>
    (
      await pg.query<{ id: string }>(
        `insert into notifications.notifications (user_id, kind, title, body, link, push_status, push_attempts, created_at, updated_at)
         values ($1, 'order_dispatched', 'Order on the way', 'BNB-1 left the store.', '/orders/BNB-1', $2, $3,
                 now() - make_interval(mins => $4::int), now() - make_interval(mins => $5::int))
         returning id`,
        [
          userId,
          options.status ?? 'pending',
          options.attempts ?? 0,
          options.minutesOld ?? 0,
          options.touchedMinutesAgo ?? options.minutesOld ?? 0,
        ],
      )
    ).rows[0]!.id;
  const row = async (id: string) =>
    (
      await pg.query<{ push_status: string; push_attempts: number }>(
        `select push_status, push_attempts from notifications.notifications where id = $1`,
        [id],
      )
    ).rows[0]!;
  const tokens = async () =>
    (
      await pg.query<{ token: string }>(`select token from notifications.devices order by token`)
    ).rows.map((r) => r.token);
  const repository = new PushRepository(db as never);
  const service = (fetch: typeof globalThis.fetch, logger = quietLogger().logger) =>
    new PushService(repository, (messages) => sendPushes(messages, fetch), logger);
  return { pg, user, device, notify, row, tokens, repository, service };
}

test('one device gets one request whose message has exactly the six fields', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const id = await app.notify(me);
  const mock = expo((messages) => messages.map(ok));

  await app.service(mock.fetch).sweep();

  assert.equal(mock.requests.length, 1);
  assert.deepEqual(mock.requests[0], [
    {
      to: token(1),
      title: 'Order on the way',
      body: 'BNB-1 left the store.',
      data: { link: '/orders/BNB-1' },
      sound: 'default',
      channelId: 'default',
    },
  ]);
  assert.deepEqual(await app.row(id), { push_status: 'sent', push_attempts: 1 });
});

test('an account with no phone ends as no_device, and nothing is sent', async () => {
  const app = await setup();
  const id = await app.notify(await app.user());
  const mock = expo((messages) => messages.map(ok));

  await app.service(mock.fetch).sweep();

  assert.equal(mock.requests.length, 0);
  assert.equal((await app.row(id)).push_status, 'no_device');
});

for (const [name, answer] of [
  ['a network error', () => new TypeError('fetch failed')],
  ['a 5xx', () => new Response('upstream down', { status: 503 })],
  [
    'a MessageRateExceeded ticket',
    (messages: PushMessage[]) => messages.map(() => error('MessageRateExceeded')),
  ],
] as const) {
  test(`${name} goes back to pending, waits a minute, and fails on the third attempt`, async () => {
    const app = await setup();
    const me = await app.user();
    await app.device(me, 1);
    const id = await app.notify(me);
    const mock = expo(answer as (messages: PushMessage[]) => Ticket[] | Response | Error);
    const service = app.service(mock.fetch);

    await service.sweep();
    assert.deepEqual(await app.row(id), { push_status: 'pending', push_attempts: 1 });

    await service.sweep();
    assert.equal(mock.requests.length, 1, 'not retried within the minute');

    for (const attempt of [2, 3]) {
      await app.pg.query(
        `update notifications.notifications set updated_at = now() - interval '61 seconds' where id = $1`,
        [id],
      );
      await service.sweep();
      assert.equal((await app.row(id)).push_attempts, attempt);
    }
    assert.equal((await app.row(id)).push_status, 'failed');
    assert.equal(mock.requests.length, 3);
  });
}

test('one dead phone and one live: sent, the dead one deleted and the live one kept', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 'dead');
  await app.device(me, 'live');
  const id = await app.notify(me);
  const mock = expo((messages) =>
    messages.map((m) => (m.to === token('dead') ? error('DeviceNotRegistered') : ok())),
  );

  await app.service(mock.fetch).sweep();

  assert.equal((await app.row(id)).push_status, 'sent');
  assert.deepEqual(await app.tokens(), [token('live')]);
});

test('every phone dead: no_device, and the phones are gone', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const id = await app.notify(me);

  await app
    .service(expo((messages) => messages.map(() => error('DeviceNotRegistered'))).fetch)
    .sweep();

  assert.equal((await app.row(id)).push_status, 'no_device');
  assert.deepEqual(await app.tokens(), []);
});

test('an InvalidCredentials ticket goes back to pending, fails on the third attempt, and its code is logged', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const id = await app.notify(me, { attempts: 2, touchedMinutesAgo: 2 });
  const { logger, lines } = quietLogger();

  await app
    .service(expo((messages) => messages.map(() => error('InvalidCredentials'))).fetch, logger)
    .sweep();

  assert.deepEqual(await app.row(id), { push_status: 'failed', push_attempts: 3 });
  assert.ok(lines.some((line) => JSON.stringify(line.detail).includes('InvalidCredentials')));
  assert.ok(!JSON.stringify(lines).includes('ExponentPushToken'), 'no token in the logs');

  const again = await app.notify(me);
  await app
    .service(expo((messages) => messages.map(() => error('InvalidCredentials'))).fetch, logger)
    .sweep();
  assert.deepEqual(await app.row(again), { push_status: 'pending', push_attempts: 1 });
});

test('one dead phone and one InvalidCredentials: the dead one deleted, the row back to pending', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 'dead');
  await app.device(me, 'other');
  const id = await app.notify(me);
  const mock = expo((messages) =>
    messages.map((m) =>
      error(m.to === token('dead') ? 'DeviceNotRegistered' : 'InvalidCredentials'),
    ),
  );

  await app.service(mock.fetch).sweep();

  assert.equal((await app.row(id)).push_status, 'pending');
  assert.deepEqual(await app.tokens(), [token('other')]);
});

test('an expired sending lease is reclaimed; a recent one is not', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const stale = await app.notify(me, {
    status: 'sending',
    attempts: 1,
    minutesOld: 5,
    touchedMinutesAgo: 3,
  });
  const recent = await app.notify(me, {
    status: 'sending',
    attempts: 1,
    minutesOld: 5,
    touchedMinutesAgo: 1,
  });

  await app.service(expo((messages) => messages.map(ok)).fetch).sweep();

  assert.deepEqual(await app.row(stale), { push_status: 'sent', push_attempts: 2 });
  assert.deepEqual(await app.row(recent), { push_status: 'sending', push_attempts: 1 });
});

test('a third attempt that died mid-send fails when its lease runs out', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const id = await app.notify(me, {
    status: 'sending',
    attempts: 3,
    minutesOld: 10,
    touchedMinutesAgo: 3,
  });
  const mock = expo((messages) => messages.map(ok));

  await app.service(mock.fetch).sweep();

  assert.equal((await app.row(id)).push_status, 'failed');
  assert.equal(mock.requests.length, 0);
});

test('anything over an hour old is failed and never sent, pending or sending', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const pending = await app.notify(me, { minutesOld: 61 });
  const sending = await app.notify(me, {
    status: 'sending',
    attempts: 1,
    minutesOld: 61,
    touchedMinutesAgo: 30,
  });
  const fresh = await app.notify(me, { minutesOld: 59 });
  const mock = expo((messages) => messages.map(ok));

  await app.service(mock.fetch).sweep();

  assert.equal((await app.row(pending)).push_status, 'failed');
  assert.equal((await app.row(sending)).push_status, 'failed');
  assert.equal((await app.row(fresh)).push_status, 'sent');
  assert.equal(mock.requests.flat().length, 1);
});

test('alerts expiring unsent or waiting too long are warned about, in counts and ages only', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  const { logger, lines } = quietLogger();
  const service = app.service(expo((messages) => messages.map(ok)).fetch, logger);

  await app.notify(me);
  await service.sweep();
  assert.equal(lines.length, 0);

  // One past the hour, and one whose sender is still holding it after ten minutes.
  await app.notify(me, { minutesOld: 61 });
  await app.notify(me, { status: 'sending', attempts: 1, minutesOld: 10, touchedMinutesAgo: 0 });
  await service.sweep();

  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.level, 'warn');
  assert.deepEqual(Object.keys(lines[0]!.detail), ['expired', 'oldestSeconds']);
  assert.equal(lines[0]!.detail.expired, 1);
  assert.ok((lines[0]!.detail.oldestSeconds as number) >= 600);

  // Late, but sent by this very sweep: still said.
  const late = await app.notify(me, { minutesOld: 10 });
  await service.sweep();
  assert.equal((await app.row(late)).push_status, 'sent');
  assert.ok((lines.at(-1)!.detail.oldestSeconds as number) >= 600);
  assert.equal(lines.at(-1)!.detail.expired, 0);
});

test('150 notifications go in two requests', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 1);
  for (let n = 0; n < 150; n += 1) await app.notify(me);
  const mock = expo((messages) => messages.map(ok));

  await app.service(mock.fetch).sweep();

  assert.deepEqual(
    mock.requests.map((r) => r.length),
    [100, 50],
  );
  const left = await app.pg.query(
    `select 1 from notifications.notifications where push_status <> 'sent'`,
  );
  assert.equal(left.rows.length, 0);
});

test('a phone shared between rows in one batch is looked up once for the whole batch', async () => {
  const app = await setup();
  const [a, b] = [await app.user(), await app.user()];
  await app.device(a, 'a');
  await app.device(b, 'b');
  await app.notify(a);
  await app.notify(b);
  const lookups: string[][] = [];
  const devicesFor = app.repository.devicesFor.bind(app.repository);
  app.repository.devicesFor = async (userIds) => {
    lookups.push([...userIds]);
    return devicesFor(userIds);
  };

  await app.service(expo((messages) => messages.map(ok)).fetch).sweep();

  assert.equal(lookups.length, 1);
  assert.equal(lookups[0]!.length, 2);
});

test('the sender sends at most 100 per request, with a timeout, and rejects an answer it cannot read', async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  const urls: string[] = [];
  let answer: () => Response = () => new Response(JSON.stringify({ data: [] }), { status: 200 });
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    urls.push(String(url));
    signals.push(init?.signal);
    const messages = JSON.parse(String(init?.body)) as PushMessage[];
    const response = answer();
    return response.status === 200 && (await response.clone().text()) === '{"data":[]}'
      ? new Response(JSON.stringify({ data: messages.map(ok) }), { status: 200 })
      : response;
  }) as typeof globalThis.fetch;
  const message = (n: number): PushMessage => ({
    to: token(n),
    title: 't',
    body: 'b',
    data: { link: null },
    sound: 'default',
    channelId: 'default',
  });

  const sent = await sendPushes(
    Array.from({ length: 250 }, (_, n) => message(n)),
    fetch,
  );

  assert.equal(MAX_MESSAGES_PER_REQUEST, 100);
  assert.equal(sent.tickets.length, 250);
  assert.deepEqual(sent.failures, []);
  assert.equal(urls.length, 3);
  assert.ok(urls.every((url) => url === EXPO_PUSH_URL));
  assert.ok(signals.every((signal) => signal instanceof AbortSignal));

  answer = () => new Response(JSON.stringify({ data: [ok()] }), { status: 200 });
  const short = await sendPushes([message(1), message(2)], fetch);
  assert.deepEqual(short.tickets, [null, null]);
  assert.match(short.failures[0]!, /tickets/i);
  answer = () => new Response('not json', { status: 200 });
  assert.deepEqual((await sendPushes([message(1)], fetch)).tickets, [null]);
  answer = () =>
    new Response(
      JSON.stringify({ errors: [{ code: 'PUSH_TOO_MANY', details: { to: token(1) } }] }),
      {
        status: 400,
      },
    );
  const refused = await sendPushes([message(1)], fetch);
  assert.deepEqual(refused.tickets, [null]);
  assert.equal(refused.failures[0], 'Expo answered 400 (PUSH_TOO_MANY).');
});

test('two sweeps on two connections never claim the same row', async () => {
  const app = await setup();
  const me = await app.user();
  for (let n = 0; n < 30; n += 1) await app.notify(me);

  const [first, second] = await Promise.all([app.repository.claim(20), app.repository.claim(20)]);

  const ids = [...first, ...second].map((row) => row.id);
  assert.equal(ids.length, 30);
  assert.equal(new Set(ids).size, 30);
});

test('the sweeper starts only in production, skips a tick while one runs, and survives a throw', async () => {
  const scheduled: { run: () => void; ms: number }[] = [];
  const every = (run: () => void, ms: number) => {
    scheduled.push({ run, ms });
    return { unref() {} };
  };
  const { logger, lines } = quietLogger();
  let calls = 0;
  let finish!: () => void;
  const sweep = () => {
    calls += 1;
    if (calls === 1) return new Promise<void>((resolve) => (finish = resolve));
    if (calls === 2) return Promise.reject(new Error('database gone'));
    return Promise.resolve();
  };

  assert.equal(startPushSweeper({ isProduction: false, sweep, logger, every }), null);
  assert.equal(scheduled.length, 0);

  const sweeper = startPushSweeper({ isProduction: true, sweep, logger, every });
  assert.ok(sweeper);
  assert.equal(scheduled[0]!.ms, 15_000);
  scheduled[0]!.run();
  scheduled[0]!.run();
  assert.equal(calls, 1, 'the second tick waits for the first');
  finish();
  await new Promise((resolve) => setImmediate(resolve));

  scheduled[0]!.run();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.ok(lines.some((line) => line.level === 'error'));

  scheduled[0]!.run();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 3, 'still running after a throw');
});

test('a sweep whose lease ran out cannot overwrite the row another sweep took over', async () => {
  const app = await setup();
  const me = await app.user();
  const id = await app.notify(me);
  const [mine] = await app.repository.claim(10);
  // The lease expires and another replica claims it again: attempt 2.
  await app.pg.query(
    `update notifications.notifications set updated_at = now() - interval '3 minutes' where id = $1`,
    [id],
  );
  const [theirs] = await app.repository.claim(10);
  assert.equal(theirs!.attempts, 2);

  await app.repository.finish(id, mine!.attempts, 'failed');
  assert.deepEqual(await app.row(id), { push_status: 'sending', push_attempts: 2 });

  await app.repository.finish(id, theirs!.attempts, 'sent');
  assert.equal((await app.row(id)).push_status, 'sent');
  await app.repository.finish(id, theirs!.attempts, 'failed');
  assert.equal((await app.row(id)).push_status, 'sent', 'a finished row stays finished');
});

test('the claim itself never takes a row past its third attempt or over an hour old', async () => {
  const app = await setup();
  const me = await app.user();
  await app.notify(me, { status: 'sending', attempts: 3, minutesOld: 10, touchedMinutesAgo: 3 });
  await app.notify(me, { minutesOld: 61 });

  assert.deepEqual(await app.repository.claim(10), []);
});

test('stopping the sweeper waits for the sweep in progress and takes no more', async () => {
  let tick!: () => void;
  const every = (run: () => void) => {
    tick = run;
    return { unref() {} };
  };
  let calls = 0;
  let finish!: () => void;
  const sweep = () => {
    calls += 1;
    return new Promise<void>((resolve) => (finish = resolve));
  };
  const sweeper = startPushSweeper({
    isProduction: true,
    sweep,
    logger: quietLogger().logger,
    every,
  })!;

  tick();
  let isStopped = false;
  const stopping = sweeper.stop().then(() => (isStopped = true));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(isStopped, false, 'waits for the running sweep');
  finish();
  await stopping;

  tick();
  assert.equal(calls, 1, 'no sweep after stop');
});

test('a failed second request leaves only its own rows to retry, not the ones Expo took', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 'a');
  await app.device(me, 'b');
  for (let n = 0; n < 60; n += 1) await app.notify(me);
  let requests = 0;
  const mock = expo((messages) => {
    requests += 1;
    return requests === 1 ? messages.map(ok) : new Response('busy', { status: 429 });
  });

  await app.service(mock.fetch).sweep();

  const counts = await app.pg.query<{ push_status: string; n: number }>(
    `select push_status, count(*)::int as n from notifications.notifications group by push_status order by push_status`,
  );
  assert.deepEqual(counts.rows, [
    { push_status: 'pending', n: 10 },
    { push_status: 'sent', n: 50 },
  ]);
});

test('tokens from two Expo projects are sent apart instead of failing the request', async () => {
  const app = await setup();
  const [a, b] = [await app.user(), await app.user()];
  await app.device(a, 'ours');
  await app.device(b, 'theirs');
  const first = await app.notify(a);
  const second = await app.notify(b);
  const mock = expo((messages) =>
    messages.length > 1
      ? new Response(
          JSON.stringify({
            errors: [
              {
                code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
                details: { '@us/app': [token('ours')], '@them/app': [token('theirs')] },
              },
            ],
          }),
          { status: 400 },
        )
      : messages.map(ok),
  );

  await app.service(mock.fetch).sweep();

  const requests = mock.requests.map((r) => r.map((m) => m.to).sort());
  assert.deepEqual(requests[0], [token('ours'), token('theirs')]);
  assert.deepEqual(requests.slice(1).sort(), [[token('ours')], [token('theirs')]]);
  assert.equal((await app.row(first)).push_status, 'sent');
  assert.equal((await app.row(second)).push_status, 'sent');
});

test('an hour-old row a live sender still holds is left to it', async () => {
  const app = await setup();
  const me = await app.user();
  const live = await app.notify(me, {
    status: 'sending',
    attempts: 1,
    minutesOld: 61,
    touchedMinutesAgo: 0,
  });

  await app.repository.expireStale();

  assert.equal((await app.row(live)).push_status, 'sending');
});

test('a database error after the send finishes every row and logs no token', async () => {
  const app = await setup();
  const me = await app.user();
  await app.device(me, 'dead');
  await app.device(me, 'live');
  const id = await app.notify(me);
  const { logger, lines } = quietLogger();
  const devicesFor = app.repository.devicesFor.bind(app.repository);
  app.repository.devicesFor = async (userIds) => {
    const found = await devicesFor(userIds);
    // The delete that follows the send now fails, with the tokens as its parameters.
    await app.pg.query(`alter table notifications.devices rename to devices_moved`);
    return found;
  };
  const mock = expo((messages) =>
    messages.map((m) => (m.to === token('dead') ? error('DeviceNotRegistered') : ok())),
  );

  await app.service(mock.fetch, logger).sweep();

  assert.equal((await app.row(id)).push_status, 'sent');
  assert.ok(lines.some((line) => line.message === 'dead push devices not deleted'));
  assert.ok(
    !JSON.stringify(lines, (_, value) =>
      value instanceof Error ? { ...value, message: value.message } : value,
    ).includes('ExponentPushToken'),
  );
});

test('one row whose outcome cannot be written does not stop the others', async () => {
  const app = await setup();
  const me = await app.user();
  const first = await app.notify(me, { minutesOld: 2 });
  const second = await app.notify(me, { minutesOld: 1 });
  const { logger, lines } = quietLogger();
  const finish = app.repository.finish.bind(app.repository);
  app.repository.finish = async (id, attempts, status) => {
    if (id === first) throw new Error('connection reset');
    return finish(id, attempts, status);
  };

  await app.service(expo((messages) => messages.map(ok)).fetch, logger).sweep();

  assert.equal((await app.row(second)).push_status, 'no_device');
  assert.ok(lines.some((line) => line.message === 'push outcome not recorded'));
});

test('a mixed-project refusal that names one project fails once instead of looping', async () => {
  let calls = 0;
  const fetch = (async () => {
    calls += 1;
    if (calls > 5) throw new Error('looping');
    return new Response(
      JSON.stringify({
        errors: [
          { code: 'PUSH_TOO_MANY_EXPERIENCE_IDS', details: { '@us/app': [token(1), token(2)] } },
        ],
      }),
      { status: 400 },
    );
  }) as typeof globalThis.fetch;
  const message = (n: number): PushMessage => ({
    to: token(n),
    title: 't',
    body: 'b',
    data: { link: null },
    sound: 'default',
    channelId: 'default',
  });

  const result = await sendPushes([message(1), message(2)], fetch);

  assert.equal(calls, 1);
  assert.deepEqual(result.tickets, [null, null]);
  assert.equal(result.failures[0], 'Expo answered 400 (PUSH_TOO_MANY_EXPERIENCE_IDS).');
});
