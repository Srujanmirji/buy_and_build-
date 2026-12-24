import { router, usePathname } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { cardTitle } from './listingCard';
import { useShortlist } from './useShortlist';

/**
 * Save to shortlist (screen 4). Over a photo it sits on a dark disc so it
 * reads on any picture; saved, the heart is filled. Saving needs an account and browsing doesn't, so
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
  const path = usePathname();
  const { isSignedIn, isSaved, toggle } = useShortlist();
  const isOn = isSignedIn && isSaved(listing.listingCode);

  const name = cardTitle(listing);

  const press = () => {
    if (!isSignedIn) return router.push(`/auth?next=${encodeURIComponent(path)}`);
    if (isOn && onUnsave) return onUnsave();
    toggle(listing);
  };

  return (
    <RoundIconButton
      icon={isOn ? 'heartFilled' : 'heart'}
      label={isOn ? `Remove ${name} from saved` : `Save ${name}`}
      onPress={press}
      variant={isOnPhoto ? 'onPhoto' : 'plain'}
      isSelected={isOn}
    />
  );
}
