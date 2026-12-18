import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postingFailureMessage } from './postingErrors.ts';

class CodedError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

test('a professional posting as owner is told to change who is posting', () => {
  const message = postingFailureMessage(new CodedError('raw', 'PROFESSIONAL_CANNOT_POST_AS_OWNER'), 'x');
  assert.match(message, /agent or builder/);
  assert.match(message, /“I am”/);
});

test('a full account is told to free storage', () => {
  assert.match(postingFailureMessage(new CodedError('raw', 'STORAGE_QUOTA_EXCEEDED'), 'x'), /storage/);
});

test('other errors keep the server sentence, and unknown ones the fallback', () => {
  assert.equal(postingFailureMessage(new CodedError('Nope', 'BAD'), 'x'), 'Nope');
  assert.equal(postingFailureMessage('weird', 'fallback'), 'fallback');
});
