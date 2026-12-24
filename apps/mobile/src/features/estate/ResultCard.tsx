import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { ListingRowCard } from './ListingRowCard';
import { SaveHeart } from './SaveHeart';
import { resultWords, type ResultKind } from './searchResults';

interface ResultCardProps {
  listing: PublicListing;
  /** One clock for the whole list, so every "2 days ago" agrees. */
  now: Date;
  size: 'large' | 'small';
}

function ResultCard({ listing, now, size }: ResultCardProps) {
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { posted: _posted, ...words } = resultWords(listing, size, now);
  const price = words.priceUnit ? `${words.price} ${words.priceUnit}` : words.price;
  const spoken = [price, words.title, words.place, words.meta, photo ? null : 'No photo yet'];

  return (
    <PhotoCard
      size={size}
      photo={photo}
      {...words}
      accessibilityLabel={spoken.filter(Boolean).join(', ').replaceAll('\n', ', ')}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      corner={<SaveHeart listing={listing} />}
    />
  );
}

/** One row of search results, in the shape `resultRows` gave it. */
export function ResultRow({ kind, items, now }: { kind: ResultKind; items: PublicListing[]; now: Date }) {
  const [first, ...rest] = items;
  if (!first) return null;
  if (kind === 'row') return <ListingRowCard listing={first} now={now} />;
  if (kind === 'large') return <ResultCard listing={first} now={now} size="large" />;
  if (kind === 'pair') {
    return (
      <View style={styles.row}>
        {items.map((listing) => (
          <ResultCard key={listing.listingCode} listing={listing} now={now} size="small" />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <View style={styles.tall}>
        <ResultCard listing={first} now={now} size="small" />
      </View>
      <View style={styles.column}>
        {rest.map((listing) => (
          // A row of its own, so the card takes the column's width and its own height.
          <View key={listing.listingCode} style={styles.fill}>
            <ResultCard listing={listing} now={now} size="small" />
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
