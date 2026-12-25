import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  codeFrom,
  groupMobile,
  RESEND_COOLDOWN_SECONDS,
  isEarlyCode,
  isNetworkFailure,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  sentNotice,
  signInErrorMessage,
  shortCodeMessage,
} from './signIn.ts';
import { OFFLINE_MESSAGE } from '../../lib/network.ts';

/** The shape `ApiError` has: an Error with the HTTP status. */
function serverError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status });
}

test('only a ten-digit Indian mobile number is sent', () => {
  assert.equal(isPlausiblePhone('9845012345'), true);
  assert.equal(isPlausiblePhone('5845012345'), false);
  assert.equal(isPlausiblePhone('984501234'), false);
  assert.equal(isPlausiblePhone('98450123456'), false);
});

test('the number is grouped 5 and 5, with no space to get stuck on while deleting', () => {
  assert.equal(groupMobile('9845012345'), '98450 12345');
  assert.equal(groupMobile('984501'), '98450 1');
  assert.equal(groupMobile('98450'), '98450');
  assert.equal(groupMobile(''), '');
});

test('resend stays off for the cooldown, then comes back', () => {
  const sentAt = 1_000_000;
  assert.equal(resendSecondsLeft(sentAt, sentAt), RESEND_COOLDOWN_SECONDS);
  assert.equal(resendSecondsLeft(sentAt, sentAt + 10_400), RESEND_COOLDOWN_SECONDS - 10);
  assert.equal(resendSecondsLeft(sentAt, sentAt + RESEND_COOLDOWN_SECONDS * 1000), 0);
  assert.equal(resendSecondsLeft(sentAt, sentAt + 999_999), 0);
});

test('a new code filled in over an older one replaces it; an extra digit does not', () => {
  assert.equal(codeFrom('123 456'), '123456');
  assert.equal(codeFrom('1234567'), '123456');
  assert.equal(codeFrom('123456789012'), '789012');
});

test('a code there within seconds of asking is too early to be the new one', () => {
  const sentAt = 1_000_000;
  assert.equal(isEarlyCode(sentAt, sentAt), true);
  assert.equal(isEarlyCode(sentAt, sentAt + 2_800), true);
  assert.equal(isEarlyCode(sentAt, sentAt + 5_000), false);
  assert.equal(isEarlyCode(sentAt, sentAt + 15_000), false);
});

test('a locked number is told the wait in whole minutes, rounded up', () => {
  assert.equal(lockedMessage(61), 'Too many tries. Try again in 2 minutes.');
  assert.equal(lockedMessage(30), 'Too many tries. Try again in 1 minute.');
  assert.equal(lockedMessage(0), 'Too many tries. Try again later.');
});

test('the notice says how many codes are left before a pause', () => {
  assert.equal(sentNotice('+919845012345', 2), 'Code sent to +919845012345. 2 codes left before a pause.');
  assert.equal(sentNotice('+919845012345', 1), 'Code sent to +919845012345. 1 code left before a pause.');
  assert.equal(sentNotice('+919845012345', 0), 'Code sent to +919845012345.');
});

test('no connection reads as offline, not as fetch internals', () => {
  const noSignal = new TypeError('Network request failed');
  assert.equal(isNetworkFailure(noSignal), true);
  assert.equal(signInErrorMessage(noSignal), OFFLINE_MESSAGE);
  assert.equal(signInErrorMessage('thrown string'), OFFLINE_MESSAGE);
});

test('the server\'s own words are shown for a wrong, expired or rate-limited code', () => {
  const wrong = serverError(401, 'That code is wrong or has expired.');
  assert.equal(isNetworkFailure(wrong), false);
  assert.equal(signInErrorMessage(wrong), 'That code is wrong or has expired.');
  assert.equal(signInErrorMessage(serverError(429, 'Too many sign-in attempts.')), 'Too many sign-in attempts.');
  assert.equal(signInErrorMessage(serverError(500, '')), 'Something went wrong. Try again.');
});

test('a failure on this phone says what failed, not that the phone is offline', () => {
  const stored = new Error('Could not save your sign-in on this phone. Try again.');
  assert.equal(signInErrorMessage(stored), stored.message);
});

test('Sign in with no new digits says what is true about the code on screen', () => {
  assert.equal(shortCodeMessage('', ''), 'Enter the 6-digit code.');
  assert.equal(shortCodeMessage('407', ''), 'Enter the 6-digit code.');
  // Six red digits show, so "enter the code" would read as nonsense.
  assert.equal(shortCodeMessage('', '407182'), 'That code did not work. Type it again or ask for a new one.');
});
