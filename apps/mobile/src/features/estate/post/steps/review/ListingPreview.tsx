import { Image, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { listingStrength, previewListing } from '@buybuild/utils/listing-form/post-preview';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { cardHeadline, listingPlace, priceParts } from '../../../listingDisplay';
import { Subhead } from '../../fields';
import type { QueuedPhoto } from '../../photoQueue';
import { sourceOf } from '../photos/PhotoTile';

interface ListingPreviewProps {
  draft: OwnerListingDraft;
  /** Photos on the draft, cover first. */
  photos: readonly QueuedPhoto[];
  token: string | null;
}

/**
 * As the website's preview beside the form: how complete the listing is with
 * the next things worth adding, and its card as buyers will see it in search.
 * A picture of the card, so nothing in it can be pressed.
 */
export function ListingPreview({ draft, photos, token }: ListingPreviewProps) {
  const c = useColors();
  const uploaded = photos.filter((photo) => photo.status === 'uploaded');
  const { percent, tips } = listingStrength(draft, uploaded.length);
  const listing = previewListing(draft, null);
  const { amount, per } = priceParts(listing);
  const headline = cardHeadline(listing);
  const place = listing.localityPublic.trim() || listingPlace(listing);
  const cover = uploaded[0];

  return (
    <View style={styles.preview}>
      <View style={styles.strength}>
        <View style={styles.strengthHead}>
          <Subhead>Listing strength</Subhead>
          <Text style={[textStyles.headline, { color: c.ink }]}>{percent}%</Text>
        </View>
        <View
          style={[styles.track, { backgroundColor: c.border }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Listing strength"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
        >
          <View style={[styles.fill, { width: `${percent}%`, backgroundColor: c.action }]} />
        </View>
        {tips.length > 0 ? (
          tips.map((tip) => (
            <Text key={tip} style={[textStyles.footnote, { color: c.muted }]}>
              {`• ${tip}`}
            </Text>
          ))
        ) : (
          <Text style={[textStyles.footnote, { color: c.muted }]}>Complete. Buyers have everything they need to decide.</Text>
        )}
      </View>

      <Subhead>How buyers will see it</Subhead>
      <View
        style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}
        accessible
        accessibilityLabel={`Preview: ${amount}${per ?? ''}, ${headline}, ${place}`}
      >
        {cover ? (
          <Image source={sourceOf(cover, token)} style={[styles.photo, { backgroundColor: c.surfaceDim }]} resizeMode="cover" />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
            <Icon name="home" size={24} color={c.muted} />
          </View>
        )}
        <View style={styles.words}>
          <Text style={[textStyles.section, { color: c.ink }]}>
            {amount}
            {per ? <Text style={[textStyles.footnote, { color: c.muted }]}>{per}</Text> : null}
          </Text>
          <Text style={[textStyles.subheadline, { color: c.ink }]}>{headline}</Text>
          <Text style={[textStyles.footnote, { color: c.muted }]}>{place}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { gap: 12 },
  strength: { gap: 6 },
  strengthHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6 },
  card: { flexDirection: 'row', gap: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card },
  photo: { width: 96, height: 96, borderRadius: radius.control },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2, justifyContent: 'center' },
});
