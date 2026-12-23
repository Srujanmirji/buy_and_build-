import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNetworkFailure } from '../features/auth/signIn.ts';
import { isUnanswered } from '../features/orders/checkoutAttempt.ts';
import { OFFLINE_MESSAGE, reachServer } from './network.ts';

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
