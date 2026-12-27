import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '@/lib/area';
import { ArchPhoto } from '@/features/ui/ArchPhoto';
import { Icon, type IconName } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { postedAgo } from '@/lib/dates';
import { imageUri } from '@/lib/images';
import { minTouch, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { postedBy } from './listingDisplay';
import { SaveHeart } from './SaveHeart';
import { mealsWords, resultWords } from './searchResults';

const PHOTO_WIDTH = 136 * scale;
const PHOTO_HEIGHT = 164 * scale;
/** The least room the words need beside the photo; with less, the photo goes above them. */
const WORDS_ROOM = 150;

/** A home in a list: seen through an arched window at the left, its words at the right, Save at the top. The whole card opens it. */
export function ListingRowCard({
  listing,
  now,
  isFirst = false,
}: {
  listing: PublicListing;
  now: Date;
  /** The first of a list has the solid button. */
  isFirst?: boolean;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const inside = width - pageEdge * 2 - 20;
  const isStacked = inside - PHOTO_WIDTH - 14 < WORDS_ROOM * fontScale;
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const { price, priceUnit, title, place } = resultWords(listing, 'small', now);
  // The "Meals included" filter also finds PGs that charge for food, so those say so honestly.
  const meals = listing.propertyType === 'pg' ? mealsWords(listing) : null;
  const sqft =
    listing.propertyType === 'pg' ? null : (listedAreaSqft(listing) ?? listing.plotAreaSqft);
  const area = sqft ? formatArea(sqft) : null;
  const isChecked = listing.listedBy === 'owner' && listing.postedByVerifiedOwner === true;
  const poster = isChecked
    ? 'Verified by Buy N Build'
    : listing.listedBy
      ? postedBy(listing)
      : null;
  const spoken = [
    priceUnit ? `${price} ${priceUnit}` : price,
    title,
    place,
    area,
    meals,
    poster,
    postedAgo(listing.publishedAt, now),
    photo ? null : 'No photo yet',
  ];

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={spoken.filter(Boolean).join(', ')}
        style={({ pressed }) => [
          isStacked ? styles.stacked : styles.beside,
          pressed && styles.pressed,
        ]}
      >
        <ArchPhoto
          photo={photo}
          width={isStacked ? inside : PHOTO_WIDTH}
          height={PHOTO_HEIGHT}
          emptyLabel="No photo yet"
        />
        <View style={[styles.words, !isStacked && styles.fill]}>
          <Text style={[textStyles.cardPrice, !isStacked && styles.clearOfSave, { color: c.ink }]}>
            {price}
            {priceUnit ? (
              <Text style={[textStyles.note, { color: c.muted }]}> {priceUnit}</Text>
            ) : null}
          </Text>
          <Text style={[textStyles.rowTitle, !isStacked && styles.clearOfSave, { color: c.ink }]}>
            {title}
          </Text>
          {place ? <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text> : null}
          <View style={styles.facts}>
            {listing.bedrooms ? <SmallFact icon="bed" label={String(listing.bedrooms)} /> : null}
            {area ? <SmallFact icon="area" label={area} /> : null}
            {meals ? <SmallFact icon="meals" label={meals} /> : null}
          </View>
          {poster ? (
            <View style={styles.poster}>
              {isChecked ? <Icon name="shield" size={16} color={c.good} /> : null}
              <Text
                style={[
                  textStyles.noteStrong,
                  styles.shrink,
                  { color: isChecked ? c.good : c.ink },
                ]}
              >
                {poster}
              </Text>
            </View>
          ) : null}
          <View style={[styles.visit, { backgroundColor: isFirst ? c.action : c.tint }]}>
            <Text style={[textStyles.buttonSmall, { color: isFirst ? c.onAction : c.ink }]}>
              Visit
            </Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.save}>
        <SaveHeart listing={listing} />
      </View>
    </View>
  );
}

function SmallFact({ icon, label }: { icon: IconName; label: string }) {
  const c = useColors();
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={16} color={c.ink} />
      <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  beside: { flexDirection: 'row', gap: 14 },
  stacked: { gap: 10 },
  words: { gap: 3 },
  fill: { flex: 1 },
  clearOfSave: { paddingRight: 44 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, marginTop: 3 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  poster: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  visit: {
    minHeight: minTouch - 4,
    marginTop: 'auto',
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  save: { position: 'absolute', top: 4, right: 4 },
  pressed: { opacity: 0.8 },
});
