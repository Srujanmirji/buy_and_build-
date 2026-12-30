import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNetworkFailure, signInErrorMessage } from '../features/auth/signIn.ts';
import { isUnanswered } from '../features/orders/checkoutAttempt.ts';
import { OFFLINE_MESSAGE, TIMEOUT_MESSAGE, isOffline, reachServer } from './network.ts';

test('a request that never reached the server says so in words for a person', async () => {
  const noSignal = new TypeError('Network request failed');

  const failure: unknown = await reachServer(() => Promise.reject(noSignal)).catch((cause: unknown) => cause);

  assert.ok(failure instanceof TypeError);
  assert.equal(failure.message, OFFLINE_MESSAGE);
  assert.equal(failure.cause, noSignal);
});

test('it is still told apart from an answer: offline screens and unanswered orders depend on it', async () => {
  const failure: unknown = await reachServer(() => Promise.reject(new TypeError('x'))).catch((cause: unknown) => cause);

  assert.equal(isNetworkFailure(failure), true);
  assert.equal(isUnanswered(failure), true);
});

test('an answer passes through untouched, refusals included', async () => {
  const refusal = new Response(null, { status: 503 });
  assert.equal(await reachServer(() => Promise.resolve(refusal)), refusal);
});

test('a stalled request is given up, says so, and is still an unanswered one', async () => {
  let signal: AbortSignal | undefined;
  const failure: unknown = await reachServer((given) => {
    signal = given;
    return new Promise<Response>(() => {});
  }, 10).catch((cause: unknown) => cause);

  assert.ok(failure instanceof TypeError);
  assert.equal(failure.message, TIMEOUT_MESSAGE);
  assert.equal(signInErrorMessage(failure), TIMEOUT_MESSAGE);
  assert.equal(signal?.aborted, true);
  assert.equal(isNetworkFailure(failure), true);
  assert.equal(isUnanswered(failure), true);
});

test('only a request that never reached the server is called offline, not a slow one', async () => {
  const unsent: unknown = await reachServer(() => Promise.reject(new TypeError('x'))).catch((cause: unknown) => cause);
  const slow: unknown = await reachServer(() => new Promise<never>(() => {}), 10).catch((cause: unknown) => cause);

  assert.equal(isOffline(unsent), true);
  assert.equal(isOffline(slow), false);
  assert.equal(isOffline(Object.assign(new Error('Down for repairs.'), { status: 503 })), false);
});

test('the limit covers reading the answer, not only its headers', async () => {
  const stalledBody = async (signal: AbortSignal) => {
    const body = await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }).catch(() => null);
    return { status: 200, body };
  };
  await assert.rejects(reachServer(stalledBody, 10), { message: TIMEOUT_MESSAGE });
});

test('a write that timed out is never said to be unsent', () => {
  assert.doesNotMatch(TIMEOUT_MESSAGE, /not sent|nothing was sent|offline/i);
});

test('a request nobody wants any more is aborted', async () => {
  const older = new AbortController();
  let isAborted = false;
  const asked = reachServer(
    (signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          isAborted = true;
          reject(new Error('Aborted'));
        });
      }),
    1_000,
    older.signal,
  );
  older.abort();
  // Before the time limit could be what stopped it.
  assert.equal(isAborted, true);
  await assert.rejects(asked);
});
