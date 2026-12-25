import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/lib/sessionContext';
import { listMySupportTickets } from './support.client';

/** The list and each message read the same answer: there is no request for one ticket. */
export function useMyTickets() {
  const { user } = useSession();
  return useQuery({
    queryKey: ['support', 'mine', user?.id ?? null],
    queryFn: listMySupportTickets,
    enabled: user !== null,
    // An answer can arrive while the list is still fresh, and its notification leads here.
    refetchOnMount: 'always',
  });
}
