import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { colors, fonts, radius } from '@/lib/theme';
import { listingPrice, priceParts, propertyTypeLabel } from './listingDisplay';
import { SellerBadge } from './SellerBadge';
import { SpecGrid } from './SpecGrid';

const POSTER = { owner: 'Owner', agent: 'Agent', builder: 'Builder' } as const;

/**
 * One result, laid out as the website's search card: photo, title, what and
 * where, the price, six facts in fixed places, who posted it, and the way to
 * reach them. No number is in the results; both buttons lead to the listing,
 * where sign-in and the reveal limit decide what is shown.
 */
export function PropertyListCard({ listing }: { listing: PublicListing }) {
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { amount, per } = priceParts(listing);
  const isSale = listing.purpose === 'sale';
  const place = listing.localityPublic.trim() || listing.city;
  const poster = POSTER[listing.listedBy ?? 'owner'];
  const open = () => router.push(`/properties/${listing.listingCode}`);

  return (
    <Pressable
      style={styles.card}
      onPress={open}
      accessibilityRole="button"
      // Read as one sentence, not as a dozen fragments.
      accessibilityLabel={`${listing.title}, ${listingPrice(listing)}, ${place}`}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
      ) : (
        <View style={[styles.photo, styles.noPhoto]}>
          <Icon name={isSale ? 'home' : 'key'} size={28} />
          <Text style={styles.noPhotoText}>No photo yet</Text>
        </View>
      )}

      <View style={styles.body}>
        <View>
          <Text style={styles.title} numberOfLines={2}>
            {listing.title}
          </Text>
          <Text style={styles.subtitle}>
            {propertyTypeLabel(listing.propertyType)} for {isSale ? 'sale' : 'rent'} in {place}
          </Text>
        </View>

        <Text style={styles.price}>
          {amount}
          {per ? <Text style={styles.per}> {per}</Text> : null}
        </Text>

        <SpecGrid listing={listing} />

        <View style={styles.badges}>
          <SellerBadge listing={listing} />
          {/* The property's paperwork, not the seller: a separate check. */}
          {listing.isVerified ? (
            <View style={styles.verified}>
              <Icon name="shield" size={14} color={colors.success} />
              <Text style={styles.verifiedText}>Verified listing</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.outline, pressed && styles.outlinePressed]}
            onPress={open}
            accessibilityRole="button"
          >
            <Icon name="phone" size={18} color={colors.ink} />
            <Text style={styles.outlineText}>View number</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}
            onPress={open}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>Contact {poster}</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  photo: { width: '100%', aspectRatio: 16 / 10, backgroundColor: colors.surfaceDim },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  noPhotoText: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
  body: { padding: 16, gap: 12 },
  title: { fontSize: 20, fontFamily: fonts.headingBold, color: colors.ink, lineHeight: 26 },
  subtitle: { marginTop: 4, fontSize: 14, fontFamily: fonts.regular, color: colors.muted, lineHeight: 20 },
  price: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink, letterSpacing: -0.5 },
  per: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, letterSpacing: 0 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: 12, fontFamily: fonts.bold, color: colors.success },
  actions: { flexDirection: 'row', gap: 10 },
  outline: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
  },
  outlinePressed: { backgroundColor: colors.actionPale },
  outlineText: { fontSize: 14, fontFamily: fonts.semibold, color: colors.ink },
  primary: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.action,
  },
  primaryPressed: { backgroundColor: colors.actionPressed },
  primaryText: { fontSize: 14, fontFamily: fonts.semibold, color: colors.onAction },
});
