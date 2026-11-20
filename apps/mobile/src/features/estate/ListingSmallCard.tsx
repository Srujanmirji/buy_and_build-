import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { furnishingLabel, listingFacts, listingPlace, priceParts, sellerBadge } from './listingDisplay';

/** Width of a carousel card, so the next one peeks in (screen 4, small card). */
export const SMALL_CARD_WIDTH = 248;
const PHOTO_HEIGHT = 150;

/** The short badge words on a photo (screen 4): only what the product verifies. */
const PHOTO_BADGE: Record<string, string> = {
  owner_verified: 'Verified owner',
  agent_verified: 'Verified agent',
  bnb_verified_agent: 'Verified agent',
};

/**
 * The small listing card for Home's carousels (screen 4): photo, price, facts
 * and place. No rating: properties have no reviews. No number: contact is on
 * the listing, behind the reveal.
 */
export function ListingSmallCard({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { amount, per } = priceParts(listing);
  const facts = [...listingFacts(listing), furnishingLabel(listing)].filter(Boolean).join(' · ');
  const place = listingPlace(listing);
  const badge = sellerBadge(listing);
  const badgeText = badge?.isVerified ? PHOTO_BADGE[badge.kind] : undefined;

  return (
    <Pressable
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={[amount + (per ?? ''), facts, place, badgeText].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View>
        {uri ? (
          <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
            <Icon name="home" size={28} color={c.muted} />
            <Text style={[textStyles.footnote, { color: c.muted }]}>No photo yet</Text>
          </View>
        )}
        {badgeText ? (
          <View style={[styles.badge, { backgroundColor: c.successPale }]}>
            <Icon name="check" size={12} color={c.success} />
            <Text style={[textStyles.caption, { color: c.success }]}>{badgeText}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.words}>
        <Text style={[textStyles.section, { color: c.ink }]}>
          {amount}
          {per ? <Text style={[textStyles.footnote, { color: c.muted }]}>{per}</Text> : null}
        </Text>
        <Text style={[textStyles.footnote, { color: c.ink }]}>{facts}</Text>
        {place ? <Text style={[textStyles.footnote, { color: c.muted }]}>{place}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: SMALL_CARD_WIDTH, gap: 8 },
  pressed: { opacity: 0.8 },
  photo: { width: '100%', height: PHOTO_HEIGHT, borderRadius: radius.card, borderCurve: 'continuous' },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  badge: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  words: { gap: 2 },
});
