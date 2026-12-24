import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { SaveHeart } from '@/features/estate/SaveHeart';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeWords } from './homeListings';

export const HOME_CARD_WIDTH = 282 * scale;
export const HOME_CARD_HEIGHT = 324 * scale;

/** A home under "New near you": its photo, the words on a white plate over the foot, Save at the top. */
export function HomeCard({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { price, home, place } = homeWords(listing, new Date());

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[price, home, place, photo ? null : 'No photo yet'].filter(Boolean).join(', ')}
        style={({ pressed }) => [styles.press, { backgroundColor: c.raised }, pressed && styles.pressed]}
      >
        <Photo source={photo} emptyLabel="No photo yet" emptyTop={34} emptyColor={c.propertiesPale} iconSize={28} />
        <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]}>{price}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{home}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
        </View>
      </Pressable>
      <View style={styles.heart}>
        <SaveHeart listing={listing} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: HOME_CARD_WIDTH },
  // A minimum, so large text makes the card taller instead of covering the photo's Save button.
  press: {
    flexGrow: 1,
    minHeight: HOME_CARD_HEIGHT,
    justifyContent: 'flex-end',
    padding: 10,
    paddingTop: 68,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  plate: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  heart: { position: 'absolute', top: 10, right: 10 },
  pressed: { opacity: 0.75 },
});
