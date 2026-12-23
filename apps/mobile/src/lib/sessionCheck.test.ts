import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endsSession, outcomeOfFailedCheck } from './sessionCheck.ts';

const refused = (status: number, code?: string) => Object.assign(new Error('No.'), { status, code });

test('only the server refusing the session itself says it is over', () => {
  for (const code of ['SESSION_REQUIRED', 'SESSION_INVALID', 'ACCOUNT_DISABLED']) {
    assert.equal(endsSession(401, code), true, code);
    assert.deepEqual(outcomeOfFailedCheck(refused(401, code)), { kind: 'signed_out' });
  }
});

test('a wrong code, or a 401 from something other than our API, signs nobody out', () => {
  assert.equal(endsSession(401, 'OTP_VERIFICATION_INVALID'), false);
  assert.equal(endsSession(401, undefined), false);
  assert.equal(endsSession(403, 'SESSION_INVALID'), false);
  assert.equal(outcomeOfFailedCheck(refused(401)).kind, 'unchecked');
});

test('no signal, a timeout or a server restarting leaves the session unchecked, with the reason', () => {
  assert.deepEqual(outcomeOfFailedCheck(new TypeError('You seem to be offline.')), {
    kind: 'unchecked',
    reason: 'You seem to be offline.',
  });
  assert.deepEqual(outcomeOfFailedCheck(refused(503)), { kind: 'unchecked', reason: 'No.' });
  assert.equal(outcomeOfFailedCheck('thrown string').kind, 'unchecked');
});
