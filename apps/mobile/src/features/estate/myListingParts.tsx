import { router, useSegments } from 'expo-router';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { ownListPath } from '@/features/navigation/sections';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { listingStatusLabel } from './listingDisplay';
import { askedLabel, ownerStatus, ownListingName, ownListingPrice } from './myListings';
import { ownListingHref } from './ownListingCard';

/** What every drawing of the owner's own listing shares: its words, its badge, its page. */

export interface MyListingRowProps {
  listing: Listing;
  /** From the one counts request; null while it loads or if it failed. */
  askedCount: number | null;
}

/** Taken down is navy, as drawn; anything else not listed here is grey. */
const BADGES: Partial<Record<Listing['status'], BadgeProps['tone']>> = {
  published: 'properties',
  expired: 'materials',
};

export const statusBadge = (status: Listing['status'], label: string) => (
  <Badge label={label} tone={status === 'rejected' ? undefined : (BADGES[status] ?? 'neutral')} />
);

/** What every shape of card says about a listing. */
export function wordsFor({ listing, askedCount }: MyListingRowProps) {
  const isDraft = listing.status === 'draft';
  const status = ownerStatus(listing)?.label ?? listingStatusLabel(listing.status);
  // A draft may not have a title or a price yet; "on request" would be a claim the poster never made.
  const title = isDraft ? listing.title.trim() || 'Untitled draft' : ownListingPrice(listing);
  const line = isDraft ? 'Not posted yet' : ownListingName(listing);
  const asked = isDraft || askedCount === null ? null : askedLabel(askedCount);
  return {
    title,
    line,
    status,
    asked,
    /** Someone asked, so the count is a link to them. */
    hasAsked: !isDraft && (askedCount ?? 0) > 0,
    /** What a button says it acts on. */
    name: isDraft ? title : line,
    photo: imageUri(listing.coverImageUrl, API_BASE_URL),
  };
}

/** "2 people asked": opens the leads page on that home alone. Back returns here. */
export function AskedLink({ listing, asked, name }: { listing: Listing; asked: string; name: string }) {
  const segments = useSegments();
  return (
    <TextLink
      label={asked}
      variant="strong"
      accessibilityLabel={`${asked} about ${name}. See who`}
      onPress={() =>
        router.push({
          pathname: ownListPath(segments, '/sell/leads'),
          params: { listing: listing.listingCode },
        })
      }
    />
  );
}

export const lowerFirst = (words: string | null) =>
  words && `${words.charAt(0).toLowerCase()}${words.slice(1)}`;

/** A live, sold or rented listing has a page; a draft opens in the posting wizard. */
export function pageOf(listing: Listing): (() => void) | null {
  if (listing.status === 'draft') return () => router.push(ownListingHref(listing.id, 'draft'));
  if (listing.status !== 'published' && listing.status !== 'unavailable') return null;
  return () => router.push(`/properties/${listing.listingCode}`);
}

/** A paused or waiting listing has no page, so its card goes to where it can be managed. */
export const manage = () => router.push('/sell/listings');

export function AddPhotos({ listing, name, style }: { listing: Listing; name: string; style: ViewStyle }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push(ownListingHref(listing.id, listing.status, 'photos'))}
      accessibilityRole="button"
      accessibilityLabel={`Add photos to ${name}`}
      style={({ pressed }) => [
        style,
        styles.addPhotos,
        { backgroundColor: c.propertiesPale },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="camera" size={28} color={c.ink} />
      <Text style={[textStyles.noteStrong, { color: c.ink }]}>Add photos</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  addPhotos: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.75 },
});
