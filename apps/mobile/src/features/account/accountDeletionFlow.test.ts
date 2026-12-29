import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCode, confirmWhy, deletionStage, isCodeReady, wasDeletedAnyway } from './accountDeletionFlow.ts';

const can = { canDelete: true, blockers: [] };
const cannot = { canDelete: false, blockers: [{ kind: 'agent_balance' as const, message: 'Withdraw your balance first.' }] };

test('nothing is offered until the server says whether the account can go', () => {
  assert.equal(deletionStage(undefined, null, false), 'checking');
  assert.equal(deletionStage(undefined, new Error('No signal'), false), 'check_failed');
});

test('what blocks deletion comes before any code, even one already sent', () => {
  assert.equal(deletionStage(cannot, null, false), 'blocked');
  assert.equal(deletionStage(cannot, null, true), 'blocked');
});

test('explain first, then the code; a failed re-check does not throw the code step away', () => {
  assert.equal(deletionStage(can, null, false), 'explain');
  assert.equal(deletionStage(can, null, true), 'code');
  assert.equal(deletionStage(can, new Error('No signal'), true), 'code');
});

test('the code is digits, 4 to 8 of them', () => {
  assert.equal(cleanCode('12 34-567890'), '12345678');
  assert.equal(isCodeReady('123'), false);
  assert.equal(isCodeReady('1234'), true);
});

const refused = (code: string) => Object.assign(new Error('refused'), { status: 401, code });

test('a session refused after a delete whose reply was lost means the account is gone', () => {
  assert.equal(wasDeletedAnyway(refused('SESSION_INVALID'), true), true);
});

test('a wrong code, or a session refused with no lost delete, is not a deletion', () => {
  assert.equal(wasDeletedAnyway(refused('INVALID_OTP'), true), false);
  assert.equal(wasDeletedAnyway(refused('SESSION_INVALID'), false), false);
  assert.equal(wasDeletedAnyway(new TypeError('offline'), true), false);
});

test('the delete button says what it is waiting for', () => {
  assert.equal(confirmWhy('123456'), '');
  assert.match(confirmWhy('12'), /^Enter the code/);
});
