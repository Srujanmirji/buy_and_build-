import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enquiryCount, enquiryProblem, holdQuestion, takeQuestion } from './projectEnquiry.ts';

test('a message needs ten characters that are not spaces at the ends', () => {
  assert.equal(enquiryProblem('   short   '), 'Write at least 10 characters.');
  assert.equal(enquiryProblem('Is it open?'), null);
});

test('the count reads as the board draws it', () => {
  assert.equal(enquiryCount('a'.repeat(80)), '80 of 1,000 characters');
});

test('what was typed comes back once, to the same project', () => {
  holdQuestion({ code: 'PRJ-1', message: 'Is a 3 BHK open?', signOutCount: 0 });
  assert.equal(takeQuestion('PRJ-2', 0), null);
  assert.equal(takeQuestion('PRJ-1', 0), 'Is a 3 BHK open?');
  assert.equal(takeQuestion('PRJ-1', 0), null);
});

test('a sign-out since then throws it away', () => {
  holdQuestion({ code: 'PRJ-1', message: 'Is a 3 BHK open?', signOutCount: 0 });
  assert.equal(takeQuestion('PRJ-1', 1), null);
  assert.equal(takeQuestion('PRJ-1', 0), null);
});
