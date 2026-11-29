import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PublicListing } from '@buybuild/contracts/types';
import { useColors } from '@/lib/useColors';
import { minTouch } from '@/lib/theme';
import { useShortlist } from './useShortlist';

const HEART = 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z';

/**
 * Save to shortlist (screen 4). Over a photo it sits on a white disc so it
 * reads on any picture. Saving needs an account and browsing doesn't, so
 * signed out it opens sign-in and comes back here (App Review 5.1.1(v)).
 */
export function SaveHeart({
  listing,
  isOnPhoto = true,
  onUnsave,
}: {
  listing: PublicListing;
  isOnPhoto?: boolean;
  /** Saved (screen 12) removes through its own path, so it can offer Undo. */
  onUnsave?: () => void;
}) {
  const c = useColors();
  const path = usePathname();
  const { isSignedIn, isSaved, toggle } = useShortlist();
  const isOn = isSignedIn && isSaved(listing.listingCode);

  const press = () => {
    if (!isSignedIn) return router.push(`/auth?next=${encodeURIComponent(path)}`);
    if (isOn && onUnsave) return onUnsave();
    toggle(listing);
  };

  return (
    <Pressable
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={isOn ? 'Saved to shortlist' : 'Save to shortlist'}
      accessibilityState={{ selected: isOn }}
      hitSlop={isOnPhoto ? 0 : 8}
      style={[styles.button, isOnPhoto && { backgroundColor: c.pageWash }]}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
        <Path
          d={HEART}
          fill={isOn ? c.actionText : 'none'}
          stroke={isOn ? c.actionText : c.ink}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
