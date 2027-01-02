import { router } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { StickyAction } from '@/features/ui/StickyAction';
import { useSession } from '@/lib/sessionContext';
import { isOwnerUnknown } from '../listingPage';
import { useMyListings } from '../useListings';
import { contactPoster } from './detailModel';
import { SaveButton } from './SaveButton';

/** False for a home off the market, for the viewer's own, and when that could not be checked. */
export function useCanContact(listing: PublicListing | undefined): boolean {
  const { user } = useSession();
  const check = useMyListings(user?.id ?? null);
  return (
    Boolean(listing?.isAvailable) &&
    !isOwnerUnknown(check) &&
    !check.data?.some((own) => own.listingCode === listing?.listingCode)
  );
}

/** Back to the home's page, which asks before any number is revealed. */
export function ContactButton({ listing }: { listing: PublicListing }) {
  return (
    <Button
      label={`Contact ${contactPoster(listing)}`}
      onPress={() =>
        router.dismissTo({
          pathname: '/properties/[code]',
          params: { code: listing.listingCode, contact: '1' },
        })
      }
    />
  );
}

/** The foot of the photos and the floor plans. */
export function MediaFoot({ listing }: { listing: PublicListing }) {
  if (!useCanContact(listing)) return null;
  return (
    <StickyAction secondary={<SaveButton listing={listing} />}>
      <ContactButton listing={listing} />
    </StickyAction>
  );
}
