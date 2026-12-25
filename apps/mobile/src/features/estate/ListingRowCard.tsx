import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, listedAreaSqft } from '@buybuild/utils/formatters';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { minTouch, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SaveHeart } from './SaveHeart';
import { mealsWords, resultWords } from './searchResults';

const PHOTO_WIDTH = 150 * scale;
const CARD_HEIGHT = 188 * scale;
/** Room a five figure rent needs on one line, at normal text size. */
const PRICE_ROOM = 96 * scale;
/** What the sides, the border, the photo, the words' padding and the heart leave no room in. */
const BESIDE_PRICE = pageEdge * 2 + 2 + PHOTO_WIDTH + 30 + (minTouch - 8);

/**
 * A PG among the results, or a row in Recently viewed: its photo at the left, the words beside it, Save at the top.
 * Where the price would break beside the photo, the photo goes above the words.
 */
export function ListingRowCard({ listing, now }: { listing: PublicListing; now: Date }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const isStacked = width - BESIDE_PRICE < PRICE_ROOM * fontScale;
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { price, priceUnit, title, place, posted } = resultWords(listing, 'small', now);
  // The "Meals included" filter also finds PGs that charge for food, so those say so honestly.
  const meals = mealsWords(listing);
  // A PG is chosen by its food, anything else by its size too (Recently viewed lists both).
  const sqft = listing.propertyType === 'pg' ? null : (listedAreaSqft(listing) ?? listing.plotAreaSqft);
  const area = sqft ? formatArea(sqft).replace('sq.ft', 'sq ft') : null;
  const spoken = [priceUnit ? `${price} ${priceUnit}` : price, title, place, area, meals, posted, photo ? null : 'No photo yet'];

  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={spoken.filter(Boolean).join(', ')}
        style={({ pressed }) => [!isStacked && styles.press, pressed && styles.pressed]}
      >
        <View style={[styles.photo, isStacked ? styles.above : styles.beside]}>
          <Photo source={photo} emptyLabel="No photo yet" emptyColor={c.propertiesPale} iconSize={28} />
        </View>
        <View style={[styles.words, !isStacked && styles.fill]}>
          <Text style={[textStyles.titleSmall, !isStacked && styles.price, { color: c.ink }]}>{price}</Text>
          {priceUnit ? <Text style={[textStyles.note, { color: c.muted }]}>{priceUnit}</Text> : null}
          <Text style={[textStyles.label, styles.below, { color: c.ink }]}>{title}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
          {area ? <Text style={[textStyles.note, { color: c.muted }]}>{area}</Text> : null}
          {meals ? (
            <View style={[styles.meals, styles.below]}>
              <Icon name="meals" size={18} color={c.ink} />
              <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>{meals}</Text>
            </View>
          ) : null}
          <Text style={[textStyles.caption, styles.posted, { color: c.muted }]}>{posted}</Text>
        </View>
      </Pressable>
      <View style={styles.heart}>
        <SaveHeart listing={listing} isOnPhoto={isStacked} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  press: { flexDirection: 'row', minHeight: CARD_HEIGHT },
  photo: { overflow: 'hidden' },
  beside: { width: PHOTO_WIDTH },
  above: { height: CARD_HEIGHT },
  words: { paddingVertical: 16, paddingLeft: 16, paddingRight: 14 },
  fill: { flex: 1 },
  // Clear of the heart.
  price: { paddingRight: minTouch - 8 },
  below: { marginTop: 8 },
  meals: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  posted: { marginTop: 'auto', paddingTop: 8 },
  heart: { position: 'absolute', top: 8, right: 8 },
  pressed: { opacity: 0.75 },
});
