import { router } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { StickyAction } from '@/features/ui/StickyAction';
import { useSession } from '@/lib/sessionContext';
import { useMyListings } from '../useListings';
import { contactPoster } from './detailModel';
import { FootButtons } from './parts';
import { SaveButton } from './SaveButton';

/** False for a home off the market, and for the viewer's own. */
export function useCanContact(listing: PublicListing | undefined): boolean {
  const { user } = useSession();
  const mine = useMyListings(user?.id ?? null).data;
  return Boolean(listing?.isAvailable) && !mine?.some((own) => own.listingCode === listing?.listingCode);
}

/** Back to the home's page, which asks before any number is revealed. */
export function ContactButton({ listing }: { listing: PublicListing }) {
  return (
    <Button
      label={`Contact ${contactPoster(listing)}`}
      onPress={() =>
        router.dismissTo({ pathname: '/properties/[code]', params: { code: listing.listingCode, contact: '1' } })
      }
    />
  );
}

/** The foot of the photos and the floor plans. */
export function MediaFoot({ listing }: { listing: PublicListing }) {
  if (!useCanContact(listing)) return null;
  return (
    <StickyAction>
      <FootButtons side={<SaveButton listing={listing} />}>
        <ContactButton listing={listing} />
      </FootButtons>
    </StickyAction>
  );
}
