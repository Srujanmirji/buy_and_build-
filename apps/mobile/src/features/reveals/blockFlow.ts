import type { BlockRequest, BlockedPerson } from '@buybuild/contracts/types';

/**
 * Blocks, then says so. Takes `mutateAsync`, not `mutate` with callbacks: a block
 * refetches the list it was made from, the card it came from unmounts, and
 * React Query drops an unmounted component's `mutate` callbacks, so the alert
 * with Undo would never show. A failure is left to the mutation's own `error`.
 */
export function blockThen(
  block: (request: BlockRequest) => Promise<BlockedPerson>,
  request: BlockRequest,
  onBlocked: (person: BlockedPerson) => void,
): Promise<void> {
  return block(request).then(onBlocked, () => undefined);
}
