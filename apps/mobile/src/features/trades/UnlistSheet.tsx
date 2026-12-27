import type { OwnProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';

interface UnlistSheetProps {
  business: OwnProvider;
  isVisible: boolean;
  onClose: () => void;
  onUnlist: () => void;
  /** Left out when it is not live, so there is nothing to pause. */
  onPause?: () => void;
  isBusy: boolean;
  /** The server's reason when the last try was refused; the sheet stays for another. */
  error: string;
}

/** Unlisting cannot be undone, so it says what goes and asks. */
export function UnlistSheet({
  business,
  isVisible,
  onClose,
  onUnlist,
  onPause,
  isBusy,
  error,
}: UnlistSheetProps) {
  return (
    <ConfirmSheet
      isVisible={isVisible}
      title={`Unlist ${business.businessName}?`}
      message={`People won’t find it any more. Its quotes are withdrawn and unfinished bookings cancelled, and each customer is told. This can’t be undone.${onPause ? ' To take a break, pause it instead.' : ''}`}
      confirmLabel="Unlist"
      isDestructive
      isLoading={isBusy}
      error={error}
      onConfirm={onUnlist}
      onClose={onClose}
      other={
        onPause ? (
          <Button
            label="Pause instead"
            variant="soft"
            accessibilityLabel={`Pause ${business.businessName} instead`}
            onPress={onPause}
            disabled={isBusy}
          />
        ) : undefined
      }
    />
  );
}
