import { router, useLocalSearchParams, usePathname } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { signInReturn } from '@/features/trades/providerSearch';
import { Button } from '@/features/ui/Button';
import { cardTitle } from '../listingCard';
import { useShortlist } from '../useShortlist';

/** Save in words, at the foot of a home's pages. The same list, and the same way back from sign-in, as `SaveHeart`. */
export function SaveButton({ listing }: { listing: PublicListing }) {
  const path = usePathname();
  const params = useLocalSearchParams();
  const { isSignedIn, isSaved, toggle } = useShortlist();
  const isOn = isSignedIn && isSaved(listing.listingCode);
  const name = cardTitle(listing);
  return (
    <Button
      label={isOn ? 'Saved' : 'Save'}
      variant="secondary"
      accessibilityLabel={isOn ? `Remove ${name} from saved` : `Save ${name}`}
      onPress={() =>
        isSignedIn ? toggle(listing) : router.push(`/auth?next=${encodeURIComponent(signInReturn(path, params))}`)
      }
    />
  );
}
