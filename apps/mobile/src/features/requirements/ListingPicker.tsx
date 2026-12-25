import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { ownListingName, ownListingPrice } from '@/features/estate/myListings';
import { OwnPhoto } from '@/features/estate/OwnPhoto';
import type { useMyListings } from '@/features/estate/useListings';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { liveListings } from './pickListing';

/** The chosen listing's photo is drawn this tall across the sheet; the others beside their words. */
const LARGE_PHOTO = 214;
const THUMB = 64;

/**
 * Which of your live listings goes with the answer, or none. The chosen one is
 * drawn large. "No listing" is always there, so a list that is still loading or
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
      {live.map((listing) => (
        <Choice
          key={listing.id}
          listing={listing}
          isSelected={listing.listingCode === selected}
          onSelect={() => onSelect(listing.listingCode)}
        />
      ))}
      <Pressable
        onPress={() => onSelect(null)}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected === null }}
        style={({ pressed }) => [
          styles.none,
          { borderColor: selected === null ? c.ink : c.controlLine },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[textStyles.label, styles.flex, { color: c.ink }]}>
          Send my message without a listing
        </Text>
        <Mark isOn={selected === null} />
      </Pressable>
      <Text style={[textStyles.note, { color: c.muted }]}>Only your live listings are here.</Text>
    </View>
  );
}

function Choice({
  listing,
  isSelected,
  onSelect,
}: {
  listing: Listing;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const c = useColors();
  const price = ownListingPrice(listing);
  const name = ownListingName(listing);
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);

  return (
    <Pressable
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={`${price}, ${name}`}
      style={({ pressed }) => [
        styles.card,
        !isSelected && styles.row,
        {
          borderColor: isSelected ? c.ink : c.controlLine,
          backgroundColor: isSelected ? c.propertiesPale : c.page,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={isSelected ? styles.large : styles.thumb}>
        <OwnPhoto url={photo} />
      </View>
      <View style={isSelected ? styles.largeWords : [styles.words, styles.flex]}>
        <Text style={[textStyles.heading, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{name}</Text>
      </View>
      <View style={isSelected && styles.over}>
        <Mark isOn={isSelected} isOverPhoto={isSelected} />
      </View>
    </Pressable>
  );
}

/** On the chosen photo it wears a white ring, so it shows on a dark one. */
function Mark({ isOn, isOverPhoto = false }: { isOn: boolean; isOverPhoto?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.mark,
        { borderColor: isOn ? c.ink : c.muted, backgroundColor: isOn ? c.ink : c.page },
        isOverPhoto && [styles.ringed, { borderColor: c.page }],
      ]}
    >
      {isOn ? <Icon name="check" size={18} color={c.onInk} /> : null}
    </View>
  );
}

const round = { borderRadius: radius.control, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: { ...round, overflow: 'hidden', borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingRight: 16 },
  large: { height: LARGE_PHOTO * scale },
  thumb: { ...round, width: THUMB * scale, height: THUMB * scale, overflow: 'hidden' },
  words: { paddingVertical: 2 },
  largeWords: { paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1 },
  over: { position: 'absolute', top: 12, right: 12 },
  none: {
    ...round,
    minHeight: 56,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mark: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringed: { width: 34, height: 34, borderWidth: 2 },
  pressed: { opacity: 0.75 },
});
