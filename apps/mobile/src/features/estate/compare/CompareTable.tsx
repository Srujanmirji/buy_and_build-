import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { NoteCard } from '@/features/estate/NoteCard';
import { homeName } from '@/features/estate/listingCard';
import { postedBy, priceParts, unavailableLabel } from '@/features/estate/listingDisplay';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  MAX_COMPARE,
  compareGroups,
  compareNoun,
  compareTitle,
  inShort,
  seeLabel,
  type CompareRow,
} from './compareModel';

const GAP = 10;

const placeOf = (listing: PublicListing) => listing.localityPublic.trim() || listing.city;
const nameOf = (listing: PublicListing) => `${homeName(listing)}, ${placeOf(listing)}`;

/** The picked properties as columns: photo and price, then money, space and moving in. */
export function CompareTable({
  listings,
  onRemove,
  onChange,
}: {
  listings: readonly PublicListing[];
  onRemove: (code: string) => void;
  /** Opens the choice of what to compare. */
  onChange: () => void;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const noun = compareNoun(compareTitle(listings));
  const groups = compareGroups(listings);
  const short = inShort(listings);
  return (
    <View>
      <View style={styles.columns}>
        {listings.map((listing) => (
          <Column
            key={listing.listingCode}
            listing={listing}
            onRemove={() => onRemove(listing.listingCode)}
          />
        ))}
      </View>
      <Pressable
        onPress={onChange}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.add,
          { borderColor: c.controlLine },
          pressed && styles.pressed,
        ]}
      >
        <Icon name={listings.length < MAX_COMPARE ? 'plus' : 'compare'} size={20} color={c.ink} />
        <Text style={[textStyles.rowTitle, styles.shrink, { color: c.ink }]}>
          {listings.length < MAX_COMPARE
            ? `Add ${listings.length === 2 ? 'a third' : 'another'} ${noun}`
            : `Change ${noun}s`}
        </Text>
      </Pressable>
      {groups.some(({ rows }) => rows.some(({ best }) => best !== null)) ? (
        <View style={styles.key}>
          <Icon name="check" size={18} color={c.good} />
          <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>
            A green tick marks the better number
          </Text>
        </View>
      ) : null}
      {groups.map(({ title, rows }) => (
        <Group key={title} title={title} rows={rows} listings={listings} />
      ))}
      {short ? (
        <View style={styles.note}>
          <NoteCard icon="ruler" title="In short" message={short} />
        </View>
      ) : null}
      <View style={[styles.columns, styles.see]}>
        {listings.map((listing) => (
          <View key={listing.listingCode} style={styles.column}>
            <Button
              label={seeLabel(noun, listings.length, width, fontScale)}
              variant="secondary"
              size="pill"
              isStretched
              accessibilityLabel={`See ${nameOf(listing)}`}
              onPress={() => router.push(`/properties/${listing.listingCode}`)}
            />
          </View>
        ))}
      </View>
      <Text style={[textStyles.note, styles.footnote, { color: c.muted }]}>
        {`As stated by whoever listed each ${noun}. Your picks stay on this phone.`}
      </Text>
    </View>
  );
}

function Column({ listing, onRemove }: { listing: PublicListing; onRemove: () => void }) {
  const c = useColors();
  const { amount, per } = priceParts(listing);
  const price = per ? `${amount} a month` : amount;
  const off = listing.isAvailable ? null : unavailableLabel(listing);
  return (
    <View style={[styles.column, styles.card, { backgroundColor: c.page }]}>
      <Pressable
        onPress={() => router.push(`/properties/${listing.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[price, nameOf(listing), off].filter(Boolean).join(', ')}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.photo}>
          <Photo
            source={smallCopy(imageUri(listing.coverImageUrl, API_BASE_URL))}
            emptyColor={c.tint}
            emptyLabel="No photo"
            iconSize={24}
          />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.price, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit>
            {amount}
          </Text>
          {per ? <Text style={[textStyles.caption, { color: c.muted }]}>a month</Text> : null}
          <Text style={[textStyles.label, { color: c.ink }]}>{homeName(listing)}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{placeOf(listing)}</Text>
          {off ? <Badge label={off} tone="neutral" /> : null}
          {listing.listedBy ? (
            <View style={[styles.poster, { backgroundColor: c.tint }]}>
              <Text style={[textStyles.noteStrong, { color: c.ink }]}>{postedBy(listing)}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      {/* Beside the card's own button, not inside it, so each is its own target. */}
      <View style={styles.remove}>
        <RoundIconButton
          icon="close"
          label={`Remove ${nameOf(listing)} from comparison`}
          onPress={onRemove}
          iconSize={20}
        />
      </View>
    </View>
  );
}

function Group({
  title,
  rows,
  listings,
}: {
  title: string;
  rows: readonly CompareRow[];
  listings: readonly PublicListing[];
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Large text leaves a third of the screen too narrow for a word: one line per property instead.
  const isStacked = fontScale > stackFromScale;
  // "Semi-furnished" fits a third of a 360 screen only one size down.
  const value = width < 400 && listings.length > 2 ? textStyles.noteStrong : textStyles.label;
  return (
    <OverlapCard>
      <SectionTitle title={title} />
      {rows.map((row) => (
        <View
          key={row.label}
          style={[styles.fact, { borderColor: c.line }]}
          accessible
          accessibilityLabel={`${row.label}. ${listings
            .map(
              (listing, at) =>
                `${nameOf(listing)}: ${row.values[at]}${row.best === at ? ', the better number' : ''}`,
            )
            .join('. ')}`}
        >
          <Text style={[textStyles.note, { color: c.muted }]}>{row.label}</Text>
          <View style={isStacked ? styles.stacked : styles.columns}>
            {listings.map((listing, at) => (
              <View key={listing.listingCode} style={[styles.value, !isStacked && styles.column]}>
                <Text style={[value, styles.shrink, { color: c.ink }]}>
                  {isStacked
                    ? `${homeName(listing)}, ${placeOf(listing)}: ${row.values[at]}`
                    : row.values[at]}
                </Text>
                {row.best === at ? <Icon name="check" size={16} color={c.good} /> : null}
              </View>
            ))}
          </View>
        </View>
      ))}
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: GAP },
  column: { flex: 1 },
  card: { padding: 8, paddingBottom: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: {
    height: 120 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  remove: { position: 'absolute', top: 12, right: 12 },
  words: { paddingTop: 10, paddingHorizontal: 4, gap: 2 },
  poster: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  add: {
    marginTop: 12,
    minHeight: 60,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radius.card,
  },
  key: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fact: { marginTop: 10, gap: 4, paddingTop: 10, borderTopWidth: 1 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  stacked: { gap: 6 },
  pressed: { opacity: 0.75 },
  see: { marginTop: 12 },
  note: { marginTop: 12 },
  footnote: { marginTop: 14 },
});
