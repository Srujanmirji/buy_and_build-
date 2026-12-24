import { router } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { fullCardWords } from './fullCardWords';
import type { CardDetail } from './listingCard';
import { SaveHeart } from './SaveHeart';

export interface ListingFullCardProps {
  listing: PublicListing;
  /** One clock for the whole list, so every "2 days ago" agrees. */
  now: Date;
  /** Page 2 draws one height for each size, so this no longer changes anything. */
  photoHeight?: number;
  /** Who listed it and when (Search), or whether it is ready to move in (Saved). */
  detail?: CardDetail;
  /** `small`: half of a two-up row. */
  size?: 'large' | 'small';
  /** Saved removes through its own path, so it can offer Undo. */
  onUnsave?: () => void;
}

/**
 * The listing card: the photo, with price, what and where on a white plate over
 * its foot. No number: contact is behind the reveal on the listing.
 */
export function ListingFullCard({ listing, now, detail = 'posted', size = 'large', onUnsave }: ListingFullCardProps) {
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const words = fullCardWords(listing, detail, size, now);
  const spoken = [words.price, words.title, words.place, words.meta, photo ? null : 'No photo yet']
    .filter(Boolean)
    .join(', ')
    .replaceAll('\n', ', ');

  return (
    <PhotoCard
      size={size}
      photo={photo}
      {...words}
      accessibilityLabel={spoken}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      corner={<SaveHeart listing={listing} onUnsave={onUnsave} />}
    />
  );
}
