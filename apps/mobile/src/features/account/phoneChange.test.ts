import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asksForSupport,
  endsCodeStep,
  phoneChangeMessage,
  wasChangedAnyway,
} from './phoneChange.ts';

const refusal = (code: string, status = 409, message = 'Server words.') =>
  Object.assign(new Error(message), { status, code });

test('each refusal of a new number has its own words', () => {
  const words = [
    'PHONE_IN_USE',
    'PHONE_CHANGE_NOT_ALLOWED',
    'PHONE_CHANGE_LIMIT',
    'PHONE_UNCHANGED',
  ].map((code) => phoneChangeMessage(refusal(code)));
  assert.equal(new Set(words).size, 4);
  for (const word of words) assert.notEqual(word, 'Server words.');
  assert.match(words[0] ?? '', /already has an account/);
  assert.match(words[1] ?? '', /only be changed by our team/);
  assert.match(words[2] ?? '', /too many times recently/);
  assert.match(words[3] ?? '', /already your number/);
});

test('a wrong code, a lock and no signal are said as sign-in says them', () => {
  assert.equal(phoneChangeMessage(refusal('OTP_VERIFICATION_INVALID', 401)), 'Server words.');
  assert.equal(phoneChangeMessage(refusal('OTP_LOCKED', 429)), 'Server words.');
  assert.match(phoneChangeMessage(new TypeError('Network request failed')), /offline/i);
});

test('the code step is left only when another code could not help', () => {
  for (const code of [
    'PHONE_IN_USE',
    'PHONE_CHANGE_NOT_ALLOWED',
    'PHONE_CHANGE_LIMIT',
    'PHONE_UNCHANGED',
    'PHONE_CHANGE_CONFLICT',
    'ACCOUNT_BLOCKED',
  ]) {
    assert.equal(endsCodeStep(refusal(code)), true, code);
  }
  assert.equal(endsCodeStep(refusal('OTP_VERIFICATION_INVALID', 401)), false);
  assert.equal(endsCodeStep(refusal('OTP_LOCKED', 429)), false);
  assert.equal(endsCodeStep(new TypeError('Network request failed')), false);
});

test('unchanged after a lost reply means the change went through', () => {
  assert.equal(wasChangedAnyway(refusal('PHONE_UNCHANGED', 400), true), true);
  assert.equal(wasChangedAnyway(refusal('PHONE_UNCHANGED', 400), false), false);
  assert.equal(wasChangedAnyway(refusal('PHONE_IN_USE'), true), false);
});

test('support is offered only where the team has to act', () => {
  const offers = (code: string) => asksForSupport(phoneChangeMessage(refusal(code)));
  assert.equal(offers('PHONE_CHANGE_NOT_ALLOWED'), true);
  assert.equal(offers('PHONE_CHANGE_LIMIT'), true);
  assert.equal(offers('PHONE_IN_USE'), false);
  assert.equal(asksForSupport('Enter a 10-digit mobile number.'), false);
});
