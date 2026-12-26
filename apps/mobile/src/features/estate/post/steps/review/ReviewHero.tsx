import { StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftCard } from '../../draftCard';
import type { QueuedPhoto } from '../../photoQueue';
import { postedByLine, reviewFacts } from '../../rowValues';
import { sourceOf } from '../photos/photoSource';

interface ReviewHeroProps {
  draft: OwnerListingDraft;
  /** Photos on the draft, cover first. */
  photos: readonly QueuedPhoto[];
  token: string | null;
}

/** The listing as buyers will see it: its cover, price, name and a few facts. */
export function ReviewHero({ draft, photos, token }: ReviewHeroProps) {
  const c = useColors();
  const { price, unit, name, city } = draftCard(draft);
  const facts = reviewFacts(draft);
  const cover = photos.find((photo) => photo.status === 'uploaded');
  const { source, headers } = cover ? sourceOf(cover, token) : { source: null, headers: undefined };

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <View style={styles.photo}>
        <Photo source={source} headers={headers} iconSize={40} emptyLabel="No photos added yet" />
        <View style={styles.poster}>
          <PhotoLabel label={postedByLine(draft.role)} />
        </View>
      </View>
      <View style={styles.words}>
        <View style={styles.price} accessible>
          <Text style={[textStyles.cardPrice, { color: c.ink }]}>{price}</Text>
          {unit ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{unit}</Text> : null}
        </View>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
        {city ? <Text style={[textStyles.caption, { color: c.muted }]}>{city}</Text> : null}
        {facts.length > 0 ? (
          <View style={styles.facts}>
            {facts.map((fact) => (
              <View key={fact.text} style={styles.fact}>
                <Icon name={fact.icon} size={17} color={c.ink} />
                <Text style={[textStyles.captionStrong, { color: c.ink }]}>{fact.text}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { height: 196, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  poster: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  words: { paddingTop: 10, paddingHorizontal: 6, paddingBottom: 6, gap: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  facts: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
