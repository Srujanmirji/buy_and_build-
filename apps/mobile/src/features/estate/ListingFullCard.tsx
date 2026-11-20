import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { cardHeadline, cardMeta, photoBadge, pricePerSqft, priceParts } from './listingDisplay';
import { PhotoBadge } from './PhotoBadge';
import { SaveHeart } from './SaveHeart';

const PHOTO_HEIGHT = 180;

/**
 * The full listing card (screen 4), for search results: photo with the
 * verified badge, save and photo count, then price, what it is, and where,
 * readiness and who posted when. No rating (properties have no reviews) and
 * no number (contact is behind the reveal on the listing).
 */
export function ListingFullCard({ listing, now }: { listing: PublicListing; now: Date }) {
  const c = useColors();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { amount, per } = priceParts(listing);
  const perSqft = pricePerSqft(listing);
  const headline = cardHeadline(listing);
  const meta = cardMeta(listing, now);
  const badge = photoBadge(listing);
  const photoCount = listing.photos?.length ?? 0;
  const open = () => router.push(`/properties/${listing.listingCode}`);

  return (
    <View style={styles.card}>
      <View>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={[`${amount}${per ?? ''}`, headline, meta, badge].filter(Boolean).join(', ')}
        >
          {uri ? (
            <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
          ) : (
            <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
              <Icon name="home" size={28} color={c.muted} />
              <Text style={[textStyles.footnote, { color: c.muted }]}>No photos yet</Text>
            </View>
          )}
        </Pressable>
        {badge ? <PhotoBadge label={badge} /> : null}
        <View style={styles.heart}>
          <SaveHeart listing={listing} />
        </View>
        {photoCount > 1 ? (
          <View style={[styles.count, { backgroundColor: c.scrim }]} accessible accessibilityLabel={`${photoCount} photos`}>
            <Text style={[textStyles.caption, { color: c.white }]}>1 / {photoCount}</Text>
          </View>
        ) : null}
      </View>

      {/* The words are the same tap target as the photo, but read once (the photo carries the label). */}
      <Pressable onPress={open} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.words}>
        <View style={styles.priceRow}>
          <Text style={[textStyles.title, styles.price, { color: c.ink }]}>
            {amount}
            {per ? <Text style={[textStyles.subheadline, { color: c.muted }]}>{per}</Text> : null}
          </Text>
          {perSqft ? <Text style={[textStyles.footnote, { color: c.muted }]}>{perSqft}</Text> : null}
        </View>
        <Text style={[textStyles.headline, { color: c.ink }]}>{headline}</Text>
        {meta ? <Text style={[textStyles.footnote, { color: c.muted }]}>{meta}</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  photo: { width: '100%', height: PHOTO_HEIGHT, borderRadius: radius.card, borderCurve: 'continuous' },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  heart: { position: 'absolute', right: 8, top: 8 },
  count: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  words: { gap: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  price: { flexShrink: 1 },
});
