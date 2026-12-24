import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { cardDetail, cardPrice, cardTitle, type CardDetail } from './listingCard';
import { SaveHeart } from './SaveHeart';

/** The photo's width in the design; heights are given at this width and scale with the phone. */
const DRAWN_WIDTH = 372;

export interface ListingFullCardProps {
  listing: PublicListing;
  /** One clock for the whole list, so every "2 days ago" agrees. */
  now: Date;
  /** The photo's height in the design, at 372 wide: 300, 400 for the first result, 440 for the first saved home. */
  photoHeight?: number;
  /** How the last line ends: who posted it and when, or whether it is ready to move in. */
  detail?: CardDetail;
  /** Saved removes through its own path, so it can offer Undo. */
  onUnsave?: () => void;
}

/**
 * The listing card (SPEC 4.17): photo, then price, what and where, and one
 * quiet line. With no photo the price takes its place on a grey card. No
 * number: contact is behind the reveal on the listing.
 */
export function ListingFullCard({ listing, now, photoHeight = 300, detail = 'posted', onUnsave }: ListingFullCardProps) {
  const c = useColors();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { amount, unit } = cardPrice(listing);
  const title = cardTitle(listing);
  const line = cardDetail(listing, detail, now);

  const words = (
    <View>
      <View style={styles.price}>
        <Text
          style={[uri ? textStyles.title : textStyles.display, { color: c.ink }]}
          maxFontSizeMultiplier={uri ? undefined : displayMaxScale}
        >
          {amount}
        </Text>
        {unit ? <Text style={[textStyles.heading, { color: c.inkSoft }]}>{unit}</Text> : null}
      </View>
      <Text style={[textStyles.headingLight, uri ? styles.title : styles.titleOnGrey, { color: c.ink }]}>{title}</Text>
      {line ? <Text style={[textStyles.body, styles.line, { color: c.muted }]}>{line}</Text> : null}
    </View>
  );

  return (
    <View>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[unit ? `${amount} ${unit}` : amount, title, line, uri ? null : 'No photos added yet']
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [
          uri ? styles.withPhoto : [styles.noPhoto, { backgroundColor: c.surface }],
          pressed && styles.pressed,
        ]}
      >
        {uri ? (
          <View style={[styles.photo, { aspectRatio: DRAWN_WIDTH / photoHeight }]}>
            <Photo source={uri} />
          </View>
        ) : (
          <Text style={[textStyles.caption, styles.noPhotoNote, { color: c.muted }]}>No photos added yet</Text>
        )}
        {words}
      </Pressable>
      <View style={styles.heart}>
        <SaveHeart listing={listing} onUnsave={onUnsave} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  withPhoto: { gap: 16 },
  photo: { borderRadius: radius.card, overflow: 'hidden' },
  noPhoto: { minHeight: 264, padding: 24, gap: 16, borderRadius: radius.card, justifyContent: 'space-between' },
  // Keeps large text clear of the save button.
  noPhotoNote: { marginRight: 48 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  title: { marginTop: 4 },
  titleOnGrey: { marginTop: 6 },
  line: { marginTop: 2 },
  heart: { position: 'absolute', right: 12, top: 12 },
  pressed: { opacity: 0.75 },
});
