import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MESSAGE_MAX,
  defaultQuestion,
  questionErrors,
  sentWords,
  ticketRequest,
  messageMaxAbout,
  withRequestNumber,
  type TeamQuestion,
} from './askTeam.ts';

const filled: TeamQuestion = {
  name: ' Meena S. ',
  email: ' meena@example.com ',
  phone: '  ',
  message: 'I would like a quote.',
};

test('the question starts with the product and the pincode, and nothing made up', () => {
  assert.equal(
    defaultQuestion('OPC 53 cement', '580020'),
    'I would like a quote for: OPC 53 cement. My pincode is 580020.',
  );
  assert.equal(defaultQuestion('OPC 53 cement', null), 'I would like a quote for: OPC 53 cement.');
});

test('what the server would refuse is said under its own field', () => {
  assert.deepEqual(questionErrors(filled), {});
  assert.deepEqual(
    Object.keys(questionErrors({ name: ' ', email: 'meena@', phone: '', message: 'short' })),
    ['name', 'email', 'message'],
  );
  assert.ok(questionErrors({ ...filled, name: 'a'.repeat(121) }).name);
  assert.ok(questionErrors({ ...filled, message: 'a'.repeat(MESSAGE_MAX + 1) }).message);
  assert.equal(questionErrors({ ...filled, message: ` ${'a'.repeat(10)} ` }).message, undefined);
});

test('the request is trimmed, filed under materials, and leaves an empty phone out', () => {
  assert.deepEqual(ticketRequest(filled), {
    name: 'Meena S.',
    email: 'meena@example.com',
    message: 'I would like a quote.',
    category: 'Materials & Sellers',
  });
  assert.equal(ticketRequest({ ...filled, phone: ' +91 90000 00000 ' }).phone, '+91 90000 00000');
});

test('a message about the account is filed as a general one', () => {
  assert.equal(ticketRequest(filled, 'General Query').category, 'General Query');
});

test('a follow-up carries the request number it is about', () => {
  assert.equal(
    withRequestNumber(filled, 'BNB-HELP-2026-100001').message,
    'About request BNB-HELP-2026-100001.\n\nI would like a quote.',
  );
  assert.equal(withRequestNumber(filled, undefined), filled);
});

test('the longest message the form takes still fits the server with that line added', () => {
  const max = messageMaxAbout('BNB-HELP-2026-100001');
  const longest = { ...filled, message: 'a'.repeat(max) };
  assert.equal(questionErrors(longest, max).message, undefined);
  assert.equal(withRequestNumber(longest, 'BNB-HELP-2026-100001').message.length, MESSAGE_MAX);
  assert.ok(questionErrors({ ...filled, message: 'a'.repeat(max + 1) }, max).message);
  assert.equal(messageMaxAbout(undefined), MESSAGE_MAX);
});

test('when it was sent, on the phone’s own clock', () => {
  const now = new Date(2026, 11, 25, 15, 0);
  assert.equal(sentWords(new Date(2026, 11, 25, 10, 5).toISOString(), now), 'Sent today, 10:05 am');
  assert.equal(sentWords(new Date(2026, 11, 25, 0, 30).toISOString(), now), 'Sent today, 12:30 am');
  assert.equal(
    sentWords(new Date(2026, 11, 24, 12, 0).toISOString(), now),
    'Sent yesterday, 12:00 pm',
  );
  assert.equal(sentWords('nonsense', now), '');
});
