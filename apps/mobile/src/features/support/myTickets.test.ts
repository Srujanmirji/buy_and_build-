import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MySupportTicket } from '@buybuild/contracts/types';
import { answerWords, longDay, splitTickets, STATUS_WORDS } from './myTickets.ts';

const ticket = (over: Partial<MySupportTicket>): MySupportTicket => ({
  ticketCode: 'BNB-HELP-2026-000001',
  category: 'General Query',
  message: 'Can I use the app in Kannada?',
  status: 'open',
  answer: null,
  answeredAt: null,
  createdAt: '2026-12-10T06:00:00.000Z',
  ...over,
});

test('the newest answer leads and everything else is earlier, in the order given', () => {
  const open = ticket({ ticketCode: 'a' });
  const old = ticket({ ticketCode: 'b', status: 'answered', answeredAt: '2026-12-01T06:00:00Z' });
  const fresh = ticket({ ticketCode: 'c', status: 'answered', answeredAt: '2026-12-14T06:00:00Z' });
  assert.deepEqual(splitTickets([open, old, fresh]), { lead: fresh, earlier: [open, old] });
});

test('with nothing answered no message is put first, a closed one included', () => {
  const closed = ticket({ status: 'closed', answeredAt: '2026-12-14T06:00:00Z' });
  assert.deepEqual(splitTickets([closed]), { lead: null, earlier: [closed] });
});

test('only an answered message has an answer, and one with no words says where it went', () => {
  assert.equal(
    answerWords(ticket({ status: 'answered', answer: 'Open My listings.' })),
    'Open My listings.',
  );
  assert.equal(answerWords(ticket({ status: 'answered' })), 'We answered by email or phone.');
  assert.equal(answerWords(ticket({ status: 'open' })), null);
  assert.equal(answerWords(ticket({ status: 'closed', answeredAt: '2026-12-14T06:00:00Z' })), null);
});

test('statuses are said in plain words and dates with their year', () => {
  assert.deepEqual(STATUS_WORDS, { open: 'With our team', answered: 'Answered', closed: 'Closed' });
  assert.equal(longDay('2026-12-14T06:00:00.000Z'), '14 December 2026');
  assert.equal(longDay(null), '');
});
