import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAP_MESSAGE,
  answeredLine,
  boardFailure,
  canOpenAnother,
  deleteWarning,
  failureMessage,
  isStale,
  openCount,
  quietest,
  requirementActions,
  respondProblem,
  responseCountText,
  responsesNote,
  shareLine,
  youAnswered,
} from './requirementState.ts';

const failure = (status: number, code: string | undefined, message = 'server words') => ({ status, code, message });

test('the board 403 is a state to explain, anything else is a failure with a message', () => {
  assert.deepEqual(boardFailure(failure(403, 'REQUIREMENTS_FOR_SELLERS')), { kind: 'ineligible' });
  assert.deepEqual(boardFailure(failure(500, undefined, 'Boom')), { kind: 'failed', message: 'Boom' });
  assert.deepEqual(boardFailure(failure(500, undefined, '  ')), { kind: 'failed', message: 'Could not load requirements.' });
  // Another 403 (a suspended account, say) is not "not eligible yet": it keeps the server's sentence.
  assert.deepEqual(boardFailure(failure(403, 'ACCOUNT_SUSPENDED', 'Suspended.')), { kind: 'failed', message: 'Suspended.' });
});

test('every refusal the requirements API gives has a clear sentence', () => {
  for (const code of [
    'TOO_MANY_REQUIREMENTS',
    'REQUIREMENT_REMOVED',
    'REQUIREMENT_NOT_FOUND',
    'ALREADY_RESPONDED',
    'OWN_REQUIREMENT',
    'LISTING_NOT_YOURS',
    'SHARED_NUMBERS_DAILY_LIMIT',
  ]) {
    const text = failureMessage(failure(409, code, 'raw'), 'fallback');
    assert.notEqual(text, 'raw', code);
    assert.ok(text.length > 20, code);
  }
  assert.match(failureMessage(failure(429, 'SHARED_NUMBERS_DAILY_LIMIT'), ''), /Nothing was sent/);
  assert.match(failureMessage(failure(409, 'TOO_MANY_REQUIREMENTS'), ''), /10 open/);
  assert.match(failureMessage(failure(429, undefined), ''), /Too many tries/);
  assert.match(failureMessage(failure(401, undefined), ''), /Sign in/);
  assert.equal(failureMessage(failure(400, 'BUDGET_RANGE', 'The top budget is below the bottom.'), 'x'), 'The top budget is below the bottom.');
  assert.equal(failureMessage(failure(500, undefined, ''), 'fallback'), 'fallback');
});

test('only an answered or vanished requirement makes the list stale', () => {
  assert.ok(isStale(failure(409, 'ALREADY_RESPONDED')));
  assert.ok(isStale(failure(404, 'REQUIREMENT_NOT_FOUND')));
  assert.ok(!isStale(failure(429, 'SHARED_NUMBERS_DAILY_LIMIT')));
  assert.ok(!isStale(failure(400, undefined)));
});

test('ten open requirements is the cap, and closed or removed ones do not count', () => {
  const open = Array.from({ length: 9 }, () => ({ status: 'open' as const }));
  assert.ok(canOpenAnother(open));
  assert.ok(!canOpenAnother([...open, { status: 'open' }]));
  assert.ok(canOpenAnother([...open, { status: 'closed' }, { status: 'removed' }]));
  assert.equal(openCount([...open, { status: 'closed' }]), 9);
  assert.match(CAP_MESSAGE, /10/);
});

test('what a buyer can do depends on the status', () => {
  assert.deepEqual(requirementActions('open').toggle, { label: 'Close', next: 'closed' });
  assert.deepEqual(requirementActions('closed').toggle, { label: 'Open again', next: 'open' });
  assert.deepEqual(requirementActions('removed'), { canChange: false, toggle: null, canDelete: true });
});

test('a response needs a message of at most 1000 characters and a listing code of at most 40', () => {
  assert.deepEqual(respondProblem('Hello', ''), {});
  assert.ok(respondProblem('   ', '').message);
  assert.ok(respondProblem('x'.repeat(1001), '').message);
  assert.deepEqual(respondProblem('x'.repeat(1000), 'BNB-1'), {});
  assert.ok(respondProblem('Hi', 'x'.repeat(41)).listingCode);
});

test('an answered requirement mentions a number only if the API returned one', () => {
  assert.match(answeredLine('+919845012345'), /shared their number/);
  assert.ok(!answeredLine('+919845012345').includes('9845'));
  assert.equal(answeredLine(null), 'They see it in the app.');
  assert.equal(answeredLine(null, true), 'There is no number to show you: the buyer sees your response in the app.');
  assert.equal(responseCountText(1), '1 response');
  assert.equal(responseCountText(0), '0 responses');
});

test('answering a response: its refusals, and which of them mean the list is old', () => {
  assert.equal(failureMessage(failure(409, 'ALREADY_ANSWERED'), 'x'), 'You have already answered this response.');
  assert.equal(failureMessage(failure(404, 'RESPONSE_NOT_FOUND'), 'x'), 'That response is no longer there.');
  assert.equal(failureMessage(failure(404, 'CONTACT_UNAVAILABLE'), 'x'), 'server words');
  assert.equal(isStale(failure(409, 'ALREADY_ANSWERED')), true);
  assert.equal(isStale(failure(404, 'RESPONSE_NOT_FOUND')), true);
  assert.equal(isStale(failure(404, 'CONTACT_UNAVAILABLE')), false);
});

test('before answering, the sheet says exactly what is shared', () => {
  assert.equal(shareLine('Ravi M.', true), 'Ravi M. gets your name and number');
  assert.equal(shareLine('Ravi M.', false), 'Ravi M. gets your number');
  assert.equal(shareLine(null, false), 'They get your number');
  assert.equal(shareLine(null, true), 'They get your name and number');
});

test('an answered response says when', () => {
  const now = new Date(2026, 11, 25, 12);
  assert.equal(youAnswered(new Date(2026, 11, 20, 12).toISOString(), now), 'You answered on 20 December');
  assert.equal(youAnswered(now.toISOString(), now), 'You answered today');
});

test('the responses note says only what holds after the choice has been changed', () => {
  assert.equal(responsesNote('in_app'), 'Your number is private now. Anyone you answer gets your name and number.');
  assert.equal(
    responsesNote('share_phone'),
    'People who respond while your number is shared get it. Answer someone to be sure they have your number.',
  );
});

test('a delete says what goes, and offers closing only while it is open', () => {
  const flat = { intent: 'buy', propertyTypes: ['villa'], responseCount: 3, status: 'open' } as const;
  assert.equal(
    deleteWarning({ ...flat, propertyTypes: ['villa'] }),
    'Villa to buy, with 3 responses. You cannot get them back. To hide it and keep the responses, close it instead.',
  );
  assert.equal(
    deleteWarning({ ...flat, propertyTypes: ['villa'], responseCount: 0, status: 'removed' }),
    'Villa to buy. You cannot get it back.',
  );
});

test('at the cap, the oldest open ones with no response are offered for closing', () => {
  const one = (id: string, createdAt: string, responseCount = 0, status: 'open' | 'closed' = 'open') => ({
    id,
    createdAt,
    responseCount,
    status,
  });
  const list = [
    one('d', '2026-12-04T00:00:00Z'),
    one('a', '2026-10-02T00:00:00Z'),
    one('answered', '2026-10-01T00:00:00Z', 2),
    one('closed', '2026-09-01T00:00:00Z', 0, 'closed'),
    one('b', '2026-10-09T00:00:00Z'),
    one('c', '2026-10-14T00:00:00Z'),
  ];
  assert.deepEqual(quietest(list).map(({ id }) => id), ['a', 'b', 'c']);
});
