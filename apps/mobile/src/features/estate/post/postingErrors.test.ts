import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advisedRefusal, postingFailureMessage } from './postingErrors.ts';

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
  assert.match(message, /choose Agent or Builder/);
});

test('a full account is told to free storage', () => {
  assert.match(postingFailureMessage(new CodedError('raw', 'STORAGE_QUOTA_EXCEEDED'), 'x'), /storage/);
});

test('other errors keep the server sentence, and unknown ones the fallback', () => {
  assert.equal(postingFailureMessage(new CodedError('Nope', 'BAD'), 'x'), 'Nope');
  assert.equal(postingFailureMessage('weird', 'fallback'), 'fallback');
});

test('advice replaces the server sentence only for the two advised codes', () => {
  assert.match(advisedRefusal(new CodedError('raw', 'STORAGE_QUOTA_EXCEEDED'), 'x').message, /storage/);
  assert.match(advisedRefusal(new CodedError('raw', 'PROFESSIONAL_CANNOT_POST_AS_OWNER'), 'x').message, /agent or builder/);
  assert.equal(advisedRefusal(new CodedError('Server words', 'LISTING_LIMIT_REACHED'), 'x').message, 'Server words');
});

test('a coded refusal with a blank sentence keeps its own default and its field, not the fallback', () => {
  const limit = advisedRefusal(new CodedError('  ', 'LISTING_LIMIT_REACHED'), 'FB');
  assert.notEqual(limit.message, 'FB');
  assert.match(limit.message, /listings and drafts/);
  const contact = advisedRefusal(new CodedError('', 'TITLE_HAS_CONTACT_DETAILS'), 'FB');
  assert.notEqual(contact.message, 'FB');
  assert.ok(contact.field);
});
