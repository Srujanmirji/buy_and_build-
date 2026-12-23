import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcomeOfFailedCheck } from './sessionCheck.ts';

const refused = (status: number) => Object.assign(new Error('No.'), { status });

test('only a 401 says the session is over', () => {
  assert.deepEqual(outcomeOfFailedCheck(refused(401)), { kind: 'signed_out' });
});

test('no signal, a timeout or a server restarting leaves the session unchecked, with the reason', () => {
  assert.deepEqual(outcomeOfFailedCheck(new TypeError('You seem to be offline.')), {
    kind: 'unchecked',
    reason: 'You seem to be offline.',
  });
  assert.deepEqual(outcomeOfFailedCheck(refused(503)), { kind: 'unchecked', reason: 'No.' });
  assert.equal(outcomeOfFailedCheck('thrown string').kind, 'unchecked');
});
