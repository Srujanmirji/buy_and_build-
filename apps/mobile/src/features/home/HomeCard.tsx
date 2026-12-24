import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeWords } from './homeListings';

const NO_PHOTO = 'No photos added yet';

/** A home under "New near you": its photo with the words below, or a grey card with a large price when it has none. */
export function HomeCard({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { price, unit, line, detail } = homeWords(listing, new Date());
  const spoken = [unit ? `${price} ${unit}` : price, line, detail, photo ? null : NO_PHOTO].filter(Boolean).join(', ');

  const words = (
    <View>
      <View style={styles.price}>
        <Text
          style={[photo ? textStyles.title : textStyles.display, styles.shrink, { color: c.ink }]}
          maxFontSizeMultiplier={photo ? undefined : displayMaxScale}
        >
          {price}
        </Text>
        {unit ? <Text style={[textStyles.heading, { color: c.inkSoft }]}>{unit}</Text> : null}
      </View>
      <Text style={[textStyles.headingLight, photo ? styles.line : styles.lineAfterLarge, { color: c.ink }]}>{line}</Text>
      {detail ? <Text style={[textStyles.body, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
    </View>
  );

  return (
    <Pressable
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [
        photo ? styles.withPhoto : [styles.noPhoto, { backgroundColor: c.surface }],
        pressed && styles.pressed,
      ]}
    >
      {photo ? (
        <View style={styles.photo}>
          <Photo source={photo} />
        </View>
      ) : (
        <Text style={[textStyles.caption, { color: c.muted }]}>{NO_PHOTO}</Text>
      )}
      {words}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  withPhoto: { gap: 16 },
  photo: { aspectRatio: 372 / 300, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  noPhoto: {
    minHeight: 264,
    padding: 24,
    gap: 24,
    justifyContent: 'space-between',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  shrink: { flexShrink: 1 },
  line: { marginTop: 4 },
  lineAfterLarge: { marginTop: 6 },
  detail: { marginTop: 2 },
  pressed: { opacity: 0.75 },
});
