import { zSupportTicketReceipt } from '@buybuild/contracts/schemas';
import type { SupportTicketReceipt } from '@buybuild/contracts/types';
import { problemMessage } from '../../shared/api/problem';

export interface NewTicket {
  name: string;
  email: string;
  phone: string;
  category: string;
  priority: 'standard' | 'urgent';
  message: string;
}

/**
 * Sends a support request somewhere a person will read it.
 *
 * This form used to wait 600ms, invent a reference like #TICKET-483920, show a
 * success screen and throw the message away. Somebody with a payment problem
 * was handed a number and left waiting for a reply that could not come.
 *
 * The reference now comes back from the server, after the message is stored.
 */
export async function openSupportTicket(ticket: NewTicket): Promise<SupportTicketReceipt> {
  const response = await fetch('/v1/support/tickets', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ticket),
  });

  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(problemMessage(json, 'Could not send your message. Please try again.'));
  }

  const parsed = zSupportTicketReceipt.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
