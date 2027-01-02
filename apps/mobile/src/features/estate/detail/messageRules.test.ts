import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canMessage, messageWords } from './messageRules.ts';

test('a live home takes a message, signed in or not, before and after a reveal', () => {
  for (const kind of ['sign_in', 'reveal', 'try', 'call'] as const) {
    assert.equal(canMessage(true, kind), true, kind);
  }
});

test('your own, a sold or rented home and an owner who takes no agents do not', () => {
  assert.equal(canMessage(true, 'none'), false);
  assert.equal(canMessage(true, 'similar'), false);
  assert.equal(canMessage(true, 'check_owner'), false);
  assert.equal(canMessage(false, 'search'), false);
  // A number revealed earlier can still be called, but the home takes nothing new.
  assert.equal(canMessage(false, 'call'), false);
});

test('the words name whoever posted it, and say what is shared', () => {
  const words = messageWords('agent', '4 BHK villa');
  assert.equal(words.title, 'Message the agent');
  assert.equal(words.sentTitle, 'The agent has your message');
  assert.match(words.sharing, /your name and phone number with the agent/);
  assert.match(words.sharing, /does not use a free reveal/);
  assert.equal(
    words.sentWords,
    'It went with your name and number, so they can call you back about the 4 BHK villa.',
  );
  // The home's name is mid-sentence here, but PG stays a PG.
  assert.match(messageWords('owner', 'Room in 3 BHK flat, Keshwapur').sentWords, /about the room in 3 BHK flat, Keshwapur\.$/);
  assert.match(messageWords('owner', 'PG for women, Keshwapur').sentWords, /about the PG for women, Keshwapur\.$/);
  for (const kind of ['Industrial', 'Hospitality', 'Other residential', 'Other commercial']) {
    assert.match(messageWords('owner', `${kind}, Unkal`).sentWords, /about the property, Unkal\.$/, kind);
  }
});
