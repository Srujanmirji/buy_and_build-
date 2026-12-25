import { zSupportTicketReceipt } from '@buybuild/contracts/schemas';
import type { OpenSupportTicketData, SupportTicketReceipt } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * A message to our team. No account is needed; a signed-in person's session
 * goes with it, so the ticket is theirs.
 */
export function openSupportTicket(
  body: OpenSupportTicketData['body'],
): Promise<SupportTicketReceipt> {
  return apiRequest('/v1/support/tickets', parsedWith(zSupportTicketReceipt), {
    method: 'POST',
    body,
    fallbackError: 'Could not send your message. Please try again.',
  });
}
