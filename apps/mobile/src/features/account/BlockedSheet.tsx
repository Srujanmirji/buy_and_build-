import { useState } from 'react';
import { Sheet } from '@/features/ui/Sheet';
import { BlockedNotice } from './BlockedNotice';
import { useAccountBlock } from './useAccountBlock';

/**
 * For an action that writes on a tap, with no form to stand in front of.
 * `stop()` is called first: true means the account is blocked, so nothing is
 * sent and `sheet` (drawn anywhere in the caller's tree) says why.
 */
export function useBlockedGate() {
  const block = useAccountBlock();
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);

  const stop = () => {
    if (block) setOpen(true);
    return block !== null;
  };
  const sheet = block ? (
    <Sheet isVisible={isOpen} title="Not available" onClose={close}>
      <BlockedNotice block={block} onLeave={close} />
    </Sheet>
  ) : null;

  return { stop, sheet };
}
