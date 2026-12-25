import type { MySupportTicket } from '@buybuild/contracts/types';
import { dayMonth } from '../../lib/dayWords.ts';

/** What a person's own support messages say, apart from the screens. */
export const STATUS_WORDS: Record<MySupportTicket['status'], string> = {
  open: 'With our team',
  answered: 'Answered',
  closed: 'Closed',
};

/** The newest answer goes on top; the rest stay in the server's order. */
export function splitTickets(tickets: MySupportTicket[]) {
  const [lead = null] = tickets
    .filter((ticket) => ticket.status === 'answered')
    .sort((a, b) => (b.answeredAt ?? '').localeCompare(a.answeredAt ?? ''));
  return { lead, earlier: tickets.filter((ticket) => ticket !== lead) };
}

/** The server sends no words when the desk answered some other way. */
export function answerWords({ status, answer }: MySupportTicket): string | null {
  return status === 'answered' ? (answer ?? 'We answered by email or phone.') : null;
}

/** "14 December 2026": a "now" long ago, so the year is always said. */
export const longDay = (iso: string | null) => (iso ? dayMonth(iso, new Date(0)) : '');
