import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { cardHeadline, listingPlace, photoBadge, priceParts, unavailableLabel } from './listingDisplay';
import { SaveHeart } from './SaveHeart';

const PHOTO_SIZE = 96;
const UNAVAILABLE_OPACITY = 0.55;

export interface ListingRowCardProps {
  listing: PublicListing;
  /**
   * Saved (screen 12) removes through this, so it can offer Undo: Remove on a
   * home that left the market (it can't be opened), the heart on the rest.
   */
  onRemove?: () => void;
}

/**
 * The row card (screen 4), for Saved and Similar homes. A saved home that was
 * sold or rented stays, greyed and labelled "Sold" or "Rented out", because
 * the API keeps it so the buyer sees what happened; the label carries the
 * meaning, not the grey.
 */
export function ListingRowCard({ listing, onRemove }: ListingRowCardProps) {
  const c = useColors();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { amount, per } = priceParts(listing);
  const headline = cardHeadline(listing);
  const place = listing.localityPublic.trim() || listingPlace(listing);
  const badge = photoBadge(listing);
  const isGone = !listing.isAvailable;

  const photo = uri ? (
    <Image source={{ uri }} style={[styles.photo, isGone && styles.gone]} resizeMode="cover" />
  ) : (
    <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
      <Icon name="home" size={24} color={c.muted} />
    </View>
  );

  const words = (
    <View style={styles.words}>
      <Text style={[textStyles.section, { color: isGone ? c.muted : c.ink }]}>
        {amount}
        {per ? <Text style={[textStyles.footnote, { color: c.muted }]}>{per}</Text> : null}
      </Text>
      {isGone ? (
        <Text style={[textStyles.footnote, { color: c.muted }]}>No longer available · {headline}, {place}</Text>
      ) : (
        <>
          <Text style={[textStyles.subheadline, { color: c.ink }]}>{headline}</Text>
          <Text style={[textStyles.footnote, { color: c.muted }]}>{[place, badge].filter(Boolean).join(' · ')}</Text>
        </>
      )}
    </View>
  );

  if (isGone) {
    return (
      <View style={styles.row} accessible={false}>
        <View>
          {photo}
          <View style={[styles.goneLabel, { backgroundColor: c.ink }]}>
            <Text style={[textStyles.caption, { color: c.page }]}>{unavailableLabel(listing)}</Text>
          </View>
        </View>
        {words}
        {onRemove ? (
          <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${headline}, ${place}`} style={styles.remove}>
            <Text style={[textStyles.headline, { color: c.actionText }]}>Remove</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[`${amount}${per ?? ''}`, headline, place, badge].filter(Boolean).join(', ')}
        style={styles.open}
      >
        {photo}
        {words}
      </Pressable>
      <SaveHeart listing={listing} isOnPhoto={false} onUnsave={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: PHOTO_SIZE },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: radius.control, borderCurve: 'continuous' },
  gone: { opacity: UNAVAILABLE_OPACITY },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  goneLabel: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  words: { flex: 1, gap: 3 },
  remove: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: 4 },
});
