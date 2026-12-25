import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { displayMaxScale, minTouch, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeWords } from './homeListings';

/**
 * Page 2's drawn sizes: the picture, the blue under it, and how far the price card climbs back up.
 * A square-edged photo takes some blue above it, or it cuts off the search field's shadow.
 */
const PHOTO_ABOVE = 20;
const PHOTO_HEIGHT = 208;
const BLUE_UNDER = 46;
const CARD_LIFT = 52;
/** The words' least width beside the button, and about what one letter of the large price takes. */
const WORDS_WIDTH = 136;
const PRICE_LETTER = 17;

/** The featured home's own photo, full width in the blue block where page 2 draws its house. */
export function FeaturedPhoto({ listing }: { listing: PublicListing }) {
  return (
    <View style={styles.photo}>
      <Photo source={imageUri(listing.coverImageUrl, API_BASE_URL)} emptyLabel="No photo yet" />
    </View>
  );
}

/** The price card over the foot of the blue block. The whole card opens the home. */
export function FeaturedPrice({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { price, featured } = homeWords(listing, new Date());
  // A long price ("₹18,000 a month") takes the row, and the button drops under it.
  const wordsWidth = Math.max(WORDS_WIDTH, price.length * PRICE_LETTER) * scale;

  return (
    <View style={[styles.lifted, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={`See this home, ${price}, ${featured}`}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <OverlapCard lift={0}>
          <View style={styles.row}>
            <View style={[styles.words, { minWidth: wordsWidth }]}>
              <Text style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>{price}</Text>
              <Text style={[textStyles.bodySmall, styles.line, { color: c.muted }]}>{featured}</Text>
            </View>
            <View style={[styles.button, { backgroundColor: c.action }]}>
              <Text style={[textStyles.button, { color: c.onAction }]}>See this home</Text>
            </View>
          </View>
        </OverlapCard>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { height: PHOTO_HEIGHT * scale, marginTop: PHOTO_ABOVE, marginBottom: BLUE_UNDER },
  lifted: { marginTop: -CARD_LIFT },
  // Wraps at large text and on narrow phones: the button drops under the price rather than clip it.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // No width of its own, so a long line under the price wraps instead of pushing the button down.
  words: { flex: 1, maxWidth: '100%' },
  line: { marginTop: 2 },
  button: {
    minHeight: minTouch,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
