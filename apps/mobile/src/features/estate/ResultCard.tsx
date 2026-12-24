import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import type { IconName } from '@/features/ui/Icon';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { API_BASE_URL } from '@/lib/config';
import { postedAgo } from '@/lib/dates';
import { imageUri } from '@/lib/images';
import type { ListingDeal } from './deals';
import { ListingRowCard } from './ListingRowCard';
import { SaveHeart } from './SaveHeart';
import { RESULT_HEIGHTS, resultWords, type ResultKind } from './searchResults';

interface ResultCardProps {
  listing: PublicListing;
  /** One clock for the whole list, so every "2 days ago" agrees. */
  now: Date;
  size: 'large' | 'small';
  /** As drawn for this deal. */
  height: number;
  emptyIcon?: IconName;
}

function ResultCard({ listing, now, size, height, emptyIcon }: ResultCardProps) {
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { posted: _posted, ...words } = resultWords(listing, size, now);
  const price = words.priceUnit ? `${words.price} ${words.priceUnit}` : words.price;
  const spoken = [price, words.title, words.place, words.meta, postedAgo(listing.publishedAt, now), photo ? null : emptyIcon ? 'No photos yet' : 'No photo yet'];

  return (
    <PhotoCard
      size={size}
      height={height}
      emptyIcon={emptyIcon}
      cornerInset={size === 'large' ? 10 : 8}
      photo={photo}
      {...words}
      accessibilityLabel={spoken.filter(Boolean).join(', ').replaceAll('\n', ', ')}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      corner={<SaveHeart listing={listing} />}
    />
  );
}

/** Commercial draws the kind of place where a photo is missing. */
const placeIcon = (listing: PublicListing): IconName =>
  listing.propertyType === 'warehouse' || listing.propertyType === 'industrial' ? 'warehouse' : 'shop';

export interface ResultRowProps {
  deal: ListingDeal;
  kind: ResultKind;
  items: PublicListing[];
  /** The top of the list, which is drawn taller on Buy. */
  isFirst: boolean;
  now: Date;
}

/** One row of search results, in the shape `resultRows` gave it. */
export function ResultRow({ deal, kind, items, isFirst, now }: ResultRowProps) {
  const [first, ...rest] = items;
  if (!first) return null;
  if (kind === 'row') return <ListingRowCard listing={first} now={now} />;

  const heights = RESULT_HEIGHTS[deal];
  const card = (listing: PublicListing, size: 'large' | 'small', height: number) => (
    <ResultCard
      key={listing.listingCode}
      listing={listing}
      now={now}
      size={size}
      height={height}
      emptyIcon={deal === 'commercial' ? placeIcon(listing) : undefined}
    />
  );
  if (kind === 'large') return card(first, 'large', isFirst ? heights.first : heights.later);
  if (kind === 'pair') {
    return <View style={styles.row}>{items.map((listing) => card(listing, 'small', heights.small))}</View>;
  }
  return (
    <View style={styles.row}>
      <View style={styles.tall}>{card(first, 'small', heights.stacked)}</View>
      <View style={styles.column}>
        {rest.map((listing) => (
          // A row of its own, so the card takes the column's width and its own height.
          <View key={listing.listingCode} style={styles.fill}>
            {card(listing, 'small', heights.stacked)}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  // 1.12 to 1, as the Rent board draws it; the tall card stretches to the two beside it.
  tall: { flex: 1.12, flexDirection: 'row' },
  column: { flex: 1, gap: 12 },
  fill: { flexDirection: 'row', flexGrow: 1 },
});
