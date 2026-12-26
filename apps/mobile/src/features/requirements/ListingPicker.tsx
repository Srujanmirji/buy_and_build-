import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ownListingName, ownListingPrice } from '@/features/estate/myListings';
import { OwnPhoto } from '@/features/estate/OwnPhoto';
import type { useMyListings } from '@/features/estate/useListings';
import { RadioMark } from '@/features/reveals/CardParts';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { liveListings } from './pickListing';

/**
 * Which of your live listings goes with the answer, or none. "No listing" is always there, so a list that is still loading or
 * would not load never stops a plain message.
 */
export function ListingPicker({
  listings,
  selected,
  onSelect,
}: {
  listings: ReturnType<typeof useMyListings>;
  selected: string | null;
  onSelect: (listingCode: string | null) => void;
}) {
  const c = useColors();
  // ponytail: every live listing is drawn at once; a person has a handful.
  const live = liveListings(listings.data ?? []);

  return (
    <View
      style={styles.list}
      accessibilityRole="radiogroup"
      accessibilityLabel="Which listing fits?"
    >
      {listings.isPending ? (
        <LoadingSkeleton label="Loading your listings" variant="row" count={2} />
      ) : null}
      {listings.error && !listings.data ? (
        <View>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            Could not load your listings.
          </Text>
          <TextLink label="Try again" onPress={() => void listings.refetch()} />
        </View>
      ) : null}
      {listings.data && live.length === 0 ? (
        <Text style={[textStyles.body, { color: c.ink }]}>You have no live listings yet.</Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: c.page }]}>
        {live.map((listing) => (
          <Choice
            key={listing.id}
            label={`${ownListingPrice(listing)}, ${ownListingName(listing)}`}
            isSelected={listing.listingCode === selected}
            onSelect={() => onSelect(listing.listingCode)}
          >
            <View style={styles.thumb}>
              <OwnPhoto url={imageUri(listing.coverImageUrl, API_BASE_URL)} isThumb />
            </View>
            <View style={styles.flex}>
              <Text style={[textStyles.price, { color: c.ink }]}>{ownListingPrice(listing)}</Text>
              <Text style={[textStyles.body, { color: c.ink }]}>{ownListingName(listing)}</Text>
            </View>
          </Choice>
        ))}
        <Choice label="Send my message without a listing" isSelected={selected === null} onSelect={() => onSelect(null)}>
          <Text style={[textStyles.rowTitle, styles.flex, { color: c.ink }]}>Send my message without a listing</Text>
        </Choice>
      </View>
      <Text style={[textStyles.note, { color: c.muted }]}>Only your live listings are here.</Text>
    </View>
  );
}

function Choice({
  label,
  isSelected,
  onSelect,
  children,
}: {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {children}
      <RadioMark isOn={isSelected} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 56, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
});
