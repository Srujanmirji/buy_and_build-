import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAnswers } from './helpAnswers.ts';

const questions = (search: string, isOrdering = false) => findAnswers(search, isOrdering).map((each) => each.question);

test('an empty search shows every answer, the payment one only while materials can be ordered', () => {
  assert.equal(questions('  ').length, 5);
  // Ordering swaps the answer about your list, which is then hidden, for the payment one.
  assert.equal(questions('', true).length, 5);
});

test('a search needs every word, in the question or the answer, in any case', () => {
  assert.deepEqual(questions('SPAM number'), ['Why can I not see a number?']);
  assert.deepEqual(questions('refund'), []);
  assert.deepEqual(questions('refund', true), ['I paid but it did not work']);
});

test('asking for a price goes through your list, and the same shop can be asked again', () => {
  assert.deepEqual(questions('list 5 shops'), ['How do I ask a shop for a price?']);
  assert.deepEqual(questions('7 days'), ['Can I ask the same shop again?']);
});

test('with ordering on, nothing sends the buyer to your list', () => {
  assert.deepEqual(questions('list 5 shops', true), []);
  // A shop’s own page still takes enquiries then.
  assert.deepEqual(questions('7 days', true), ['Can I ask the same shop again?']);
});
