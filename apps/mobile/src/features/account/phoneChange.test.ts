import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asksForSupport,
  codeStepWords,
  endsCodeStep,
  isAnswerUnknown,
  isNumberStale,
  isWaitingForCode,
  needsCurrentCode,
  phoneChangeMessage,
  stepAfterRefusal,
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

test('unchanged for a number that is not the one shown means it already changed', () => {
  const unchanged = refusal('PHONE_UNCHANGED', 400);
  assert.equal(isNumberStale(unchanged, '+919000000002', '+919000000001'), true);
  assert.equal(isNumberStale(unchanged, '+919000000001', '+919000000001'), false);
  assert.equal(isNumberStale(refusal('PHONE_CHANGE_CONFLICT'), '+919000000002', '+919000000001'), true);
  assert.equal(isNumberStale(refusal('PHONE_IN_USE'), '+919000000002', '+919000000001'), false);
});

test('a lost or broken reply leaves the answer unknown, a refusal does not', () => {
  assert.equal(isAnswerUnknown(new TypeError('Network request failed')), true);
  assert.equal(isAnswerUnknown(refusal('X', 0)), true);
  assert.equal(isAnswerUnknown(refusal('X', 502)), true);
  assert.equal(isAnswerUnknown(refusal('OTP_VERIFICATION_INVALID', 401)), false);
  assert.equal(isAnswerUnknown(refusal('PHONE_IN_USE', 409)), false);
});

test('the server asks for the current number first, and says when that ran out', () => {
  assert.equal(needsCurrentCode(refusal('PHONE_NOT_CONFIRMED', 403)), true);
  assert.equal(needsCurrentCode(refusal('PHONE_IN_USE')), false);
  assert.match(phoneChangeMessage(refusal('PHONE_NOT_CONFIRMED', 403)), /15 minutes/);
});

test('a number just texted is not texted again inside the wait', () => {
  const sent = { '+919000000001': { at: 1_000, remaining: 2 } };
  assert.equal(isWaitingForCode(sent, '+919000000001', 20_000), true);
  assert.equal(isWaitingForCode(sent, '+919000000001', 31_000), false);
  assert.equal(isWaitingForCode(sent, '+919000000002', 20_000), false);
});

test('a refusal sends the person to step 1, to the number page, or nowhere', () => {
  assert.equal(stepAfterRefusal(refusal('PHONE_NOT_CONFIRMED', 403)), 'current');
  assert.equal(stepAfterRefusal(refusal('PHONE_IN_USE')), 'phone');
  assert.equal(stepAfterRefusal(refusal('OTP_VERIFICATION_INVALID', 401)), 'stay');
  assert.equal(stepAfterRefusal(new TypeError('Network request failed')), 'stay');
});

test('the two code steps read as different and name their own number', () => {
  const first = codeStepWords('current', '+91 90000 00001');
  const second = codeStepWords('new', '+91 90000 00002');
  assert.equal(first.count, 'Step 1 of 2');
  assert.equal(second.count, 'Step 2 of 2');
  assert.match(first.heading, /00001/);
  assert.match(first.explain, /the number you have now/);
  assert.match(second.heading, /00002/);
  assert.notEqual(first.button, second.button);
});

test('support is offered only where the team has to act', () => {
  const offers = (code: string) => asksForSupport(phoneChangeMessage(refusal(code)));
  assert.equal(offers('PHONE_CHANGE_NOT_ALLOWED'), true);
  assert.equal(offers('PHONE_CHANGE_LIMIT'), true);
  assert.equal(offers('PHONE_IN_USE'), false);
  assert.equal(asksForSupport('Enter a 10-digit mobile number.'), false);
});
