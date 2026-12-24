import { ScreenState } from '@/features/ui/ScreenState';

/** A product page without a pincode: a white house on the pale ground asks for one. */
export function NoPincodePanel({ onSetPincode }: { onSetPincode: () => void }) {
  return (
    <ScreenState
      kind="empty"
      tone="materials"
      isOnColour
      icon="pin"
      hasLargeIcon
      title="Set your pincode"
      message="To see the sellers near you and their prices."
      action={{ label: 'Set pincode', onPress: onSetPincode }}
    />
  );
}
