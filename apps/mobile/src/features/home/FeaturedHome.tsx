import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { postedBy } from '@/features/estate/listingDisplay';
import { ArchPhoto } from '@/features/ui/ArchPhoto';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { minTouch, pageEdge, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { homeWords } from './homeListings';

const HEIGHT = 330;

/** The newest home, seen through an arched window, with its price on a white card over the foot. The whole of it opens the home. */
export function FeaturedHome({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Large text does not fit inside the arch, which clips it: the card then stands below.
  const isStacked = fontScale > stackFromScale;
  const { price, featured } = homeWords(listing, new Date());
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);

  const card = (
    <View style={[styles.card, isStacked && styles.below, { backgroundColor: c.page }]}>
      <View style={!isStacked && styles.words}>
        <Text style={[textStyles.cardPrice, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{featured}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{postedBy(listing)}</Text>
      </View>
      <View style={[styles.button, { backgroundColor: c.action }]}>
        <Text style={[textStyles.buttonSmall, { color: c.onAction }]}>Visit</Text>
      </View>
    </View>
  );

  return (
    <View style={[styles.section, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={`See this home, ${price}, ${featured}, ${postedBy(listing)}`}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <ArchPhoto photo={photo} width={width - 2 * pageEdge - insets.left - insets.right} height={HEIGHT * scale} iconSize={40} emptyLabel="No photo yet">
          {isStacked ? null : card}
        </ArchPhoto>
        {isStacked ? card : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 14 },
  card: {
    margin: 14,
    padding: 14,
    // Wraps at large text and on a narrow phone.
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  // A column that may wrap starts a second one beside the first, off the card.
  below: { marginHorizontal: 0, marginBottom: 0, marginTop: 10, flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  button: { minHeight: minTouch, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
