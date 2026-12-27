import type { QueryClient } from '@tanstack/react-query';

/**
 * What follows an owner's action, apart from the request so it can be tested.
 * `onDone` closes the sheets as soon as the server says yes. The action then
 * stays busy until my listings are reread, so the card cannot be acted on while
 * it still shows the old listing. Search and the public page change too, but
 * nothing here waits for them.
 */
export function listingActionOptions(
  queryClient: Pick<QueryClient, 'invalidateQueries'>,
  onDone: () => void,
) {
  return {
    onSuccess: () => onDone(),
    // Success or not: a 409 means what the screen showed was stale.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['listing'] });
      return queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
  };
}
