import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAnswers } from './helpAnswers.ts';

const questions = (search: string, isOrdering = false) => findAnswers(search, isOrdering).map((each) => each.question);

test('an empty search shows every answer, the payment one only while materials can be ordered', () => {
  assert.equal(questions('  ').length, 4);
  assert.equal(questions('', true).length, 5);
});

test('a search needs every word, in the question or the answer, in any case', () => {
  assert.deepEqual(questions('SPAM number'), ['Why can I not see a number?']);
  assert.deepEqual(questions('refund'), []);
  assert.deepEqual(questions('refund', true), ['I paid but it did not work']);
});
