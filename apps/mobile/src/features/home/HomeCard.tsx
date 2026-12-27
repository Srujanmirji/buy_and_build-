import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { SaveHeart } from '@/features/estate/SaveHeart';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeWords } from './homeListings';

const HOME_CARD_WIDTH = 196 * scale;

/** A home under "New near you": a white card with its photo, the words under it, Save at the top. */
export function HomeCard({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { price, home, place } = homeWords(listing, new Date());

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[price, home, place, photo ? null : 'No photo yet']
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.photo}>
          <Photo source={photo} fallbackIcon="home" emptyColor={c.tint} iconSize={32} />
        </View>
        <Text style={[textStyles.price, styles.price, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.label, { color: c.ink }]}>{home}</Text>
        <View style={styles.place}>
          <Icon name="pin" size={15} color={c.ink} />
          <Text style={[textStyles.note, styles.fill, { color: c.muted }]}>{place}</Text>
        </View>
      </Pressable>
      <View style={styles.save}>
        <SaveHeart listing={listing} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: HOME_CARD_WIDTH,
    padding: 8,
    paddingBottom: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  photo: {
    height: 120 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  price: { marginTop: 8 },
  place: { flexDirection: 'row', gap: 4, marginTop: 2 },
  fill: { flex: 1 },
  save: { position: 'absolute', top: 12, right: 12 },
  pressed: { opacity: 0.75 },
});
