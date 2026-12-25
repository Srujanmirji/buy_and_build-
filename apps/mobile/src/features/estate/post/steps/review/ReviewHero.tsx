import { StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Photo } from '@/features/ui/Photo';
import { StatTrio } from '@/features/ui/StatTrio';
import { displayMaxScale, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftCard } from '../../draftCard';
import type { QueuedPhoto } from '../../photoQueue';
import { listedByLine, reviewStats } from '../../rowValues';
import { sourceOf } from '../photos/photoSource';

interface ReviewHeroProps {
  draft: OwnerListingDraft;
  /** Photos on the draft, cover first. */
  photos: readonly QueuedPhoto[];
  token: string | null;
}

/** The listing as buyers will see it: its cover, price, name and three numbers. */
export function ReviewHero({ draft, photos, token }: ReviewHeroProps) {
  const c = useColors();
  const { price, unit, name, city } = draftCard(draft);
  const stats = reviewStats(draft);
  const cover = photos.find((photo) => photo.status === 'uploaded');
  const { source, headers } = cover ? sourceOf(cover, token) : { source: null, headers: undefined };
  const listedBy = listedByLine(draft.role);

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      {/* Clipped here, not on the card, which would cut off its own shadow on Android. */}
      <View style={styles.photo}>
        <Photo source={source} headers={headers} iconSize={40} emptyLabel="No photos added yet" />
      </View>
      <View style={styles.words}>
        <View style={styles.price} accessible>
          <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
            {price}
          </Text>
          {unit ? <Text style={[textStyles.body, { color: c.ink }]}>{unit}</Text> : null}
        </View>
        <Text style={[textStyles.heading, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>
          {city ? `${city}, ${listedBy.charAt(0).toLowerCase()}${listedBy.slice(1)}` : listedBy}
        </Text>
        {stats.length > 0 ? (
          <View style={styles.stats}>
            <StatTrio stats={stats} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  photo: { height: 250, overflow: 'hidden', borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  words: { padding: 16, gap: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  stats: { marginTop: 14 },
});
