import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { createContext, useContext, useState } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { signInReturn } from '@/features/trades/providerSearch';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { popEase, standardEase } from '@/lib/motion';
import { cardTitle } from './listingCard';
import { useShortlist } from './useShortlist';

const POP = 1.2;
const UP_MS = 110;
const SETTLE_MS = 170;

/** Saved removes through its own path, so it can offer Undo. A card in between need not know. */
export const UnsaveContext = createContext<((listing: PublicListing) => void) | null>(null);

/**
 * Save to shortlist (screen 4). Over a photo it sits on a white circle so it
 * reads on any picture; saved, the bookmark is filled and pops once. Saving needs an account and browsing doesn't, so
 * signed out it opens sign-in and comes back here, to the same filters (App Review 5.1.1(v)).
 */
export function SaveHeart({
  listing,
  isOnPhoto = true,
}: {
  listing: PublicListing;
  isOnPhoto?: boolean;
}) {
  const onUnsave = useContext(UnsaveContext);
  const path = usePathname();
  const params = useLocalSearchParams();
  const { isSignedIn, isSaved, toggle } = useShortlist();
  const isOn = isSignedIn && isSaved(listing.listingCode);

  const name = cardTitle(listing);
  const [heartScale] = useState(() => new Animated.Value(1));

  // Started by the tap, not by the saved state, or every saved card would pop as the list loads.
  // Asked at the tap, so a list of cards holds no listener each.
  const pop = async () => {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    const step = (toValue: number, duration: number, easing: typeof popEase) =>
      Animated.timing(heartScale, { toValue, duration, easing, useNativeDriver: true });
    Animated.sequence([step(POP, UP_MS, standardEase), step(1, SETTLE_MS, popEase)]).start();
  };

  const press = () => {
    if (!isSignedIn)
      return router.push(`/auth?next=${encodeURIComponent(signInReturn(path, params))}`);
    if (isOn && onUnsave) return onUnsave(listing);
    if (!isOn) void pop();
    toggle(listing);
  };

  return (
    <RoundIconButton
      icon={isOn ? 'heartFilled' : 'heart'}
      label={isOn ? `Remove ${name} from saved` : `Save ${name}`}
      onPress={press}
      variant={isOnPhoto ? 'onPhoto' : 'plain'}
      isSelected={isOn}
      iconScale={heartScale}
    />
  );
}
