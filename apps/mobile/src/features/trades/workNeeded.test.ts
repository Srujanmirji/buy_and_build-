import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workChoices } from './workNeeded.ts';

test('a business with one trade is not asked about: its trade is the work', () => {
  assert.deepEqual(workChoices({ category: 'plumbers' }), [
    { trade: 'plumbers', sent: 'Plumbers', label: 'Plumbers' },
  ]);
  assert.equal(workChoices({ category: 'plumbers', alsoCategories: ['plumbers'] }).length, 1);
});

test('each other service is offered once, after the main trade, worded as the website sends it', () => {
  const choices = workChoices({
    category: 'contractors',
    alsoCategories: ['waterproofing', 'contractors', 'waterproofing', 'something_new'],
  });
  assert.deepEqual(
    choices.map((choice) => choice.trade),
    ['contractors', 'waterproofing', 'something_new'],
  );
  assert.equal(choices[0].sent, 'Contractors');
  // Not in the catalogue: the slug as words, never an empty name.
  assert.deepEqual(choices[2], {
    trade: 'something_new',
    sent: 'something new',
    label: 'something new',
  });
  // What the business is told is what the person is shown.
  assert.equal(choices[1]?.label, choices[1]?.sent);
});

test('every name sent fits the API’s 2 to 80 characters', () => {
  for (const choice of workChoices({ category: 'hvac', alsoCategories: ['x'.repeat(200)] })) {
    assert.ok(choice.sent.length >= 2 && choice.sent.length <= 80);
  }
});
