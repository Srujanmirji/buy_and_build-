import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { homeName } from '@/features/estate/listingCard';
import { priceParts, unavailableLabel } from '@/features/estate/listingDisplay';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, scale, shadows, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  compareNoun,
  compareRows,
  compareTitle,
  isPlateInBar,
  priceBars,
  seeLabel,
  sizeBlocks,
} from './compareModel';

/** How far the columns' tops reach into the header. */
export const COMPARE_LIFT = 72;
const GAP = 8;
/** The tallest price bar, as drawn. */
const BAR = 130;

const placeOf = (listing: PublicListing) => listing.localityPublic.trim() || listing.city;
const nameOf = (listing: PublicListing) => `${homeName(listing)}, ${placeOf(listing)}`;

/** The picked properties as columns: photo and price, rate, size, then the facts. */
export function CompareTable({
  listings,
  onRemove,
}: {
  listings: readonly PublicListing[];
  onRemove: (code: string) => void;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const noun = compareNoun(compareTitle(listings));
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
      <Rates listings={listings} />
      <Sizes listings={listings} />
      <Facts listings={listings} />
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
            source={imageUri(listing.coverImageUrl, API_BASE_URL)}
            emptyColor={c.propertiesPale}
            emptyLabel="No photo"
            iconSize={24}
          />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.price, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit>
            {amount}
          </Text>
          {per ? <Text style={[textStyles.caption, { color: c.muted }]}>a month</Text> : null}
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{homeName(listing)}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{placeOf(listing)}</Text>
          {off ? <Badge label={off} tone="neutral" /> : null}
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

function Title({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text
      style={[textStyles.titleSmall, styles.title, { color: c.ink }]}
      accessibilityRole="header"
    >
      {children}
    </Text>
  );
}

function Rates({ listings }: { listings: readonly PublicListing[] }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const bars = priceBars(listings);
  if (bars.length === 0) return null;
  return (
    <>
      <Title>Price per sq ft</Title>
      <View style={[styles.columns, styles.bars, { borderColor: c.ink }]}>
        {bars.map((bar, index) => {
          const listing = listings[index];
          const height = BAR * scale * bar.share;
          const isInside = isPlateInBar(height, fontScale);
          // On a bar too short to hold it, the plate would make it taller than a dearer one.
          const lowest = bar.isLowest ? (
            <View style={[styles.lowest, { backgroundColor: c.page }]}>
              <Text style={[textStyles.captionStrong, { color: c.ink }]}>Lowest</Text>
            </View>
          ) : null;
          const spoken = [
            listing && nameOf(listing),
            bar.amount ?? bar.missing.toLowerCase(),
            bar.isLowest ? 'lowest' : null,
          ];
          return (
            <View
              key={bar.code}
              style={styles.bar}
              accessible
              accessibilityLabel={spoken.filter(Boolean).join(', ')}
            >
              <Text
                style={[
                  bar.amount ? textStyles.price : textStyles.note,
                  styles.centre,
                  { color: c.ink },
                ]}
                numberOfLines={bar.amount ? 1 : undefined}
                adjustsFontSizeToFit={bar.amount !== null}
              >
                {bar.amount ?? bar.missing}
              </Text>
              {lowest && !isInside ? <View style={styles.above}>{lowest}</View> : null}
              {bar.amount ? (
                <View
                  style={[
                    styles.fill,
                    {
                      minHeight: height,
                      backgroundColor: bar.isLowest ? c.properties : c.propertiesStep2,
                    },
                  ]}
                >
                  {isInside ? lowest : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

function Sizes({ listings }: { listings: readonly PublicListing[] }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const blocks = sizeBlocks(listings);
  if (blocks.length === 0) return null;
  const column = (width - pageEdge * 2 - GAP * (blocks.length - 1)) / blocks.length;
  return (
    <>
      <Title>Size</Title>
      <View style={[styles.columns, styles.sizes]}>
        {blocks.map((block, index) => {
          const listing = listings[index];
          // Never so small that its number does not fit.
          const side = Math.min(column, 150) * Math.max(0.75, Math.sqrt(block.share));
          return (
            <View
              key={block.code}
              style={styles.size}
              accessible
              accessibilityLabel={[
                listing && nameOf(listing),
                block.amount ? `${block.amount} sq ft` : 'size not stated',
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <View
                style={[
                  styles.block,
                  {
                    width: side,
                    minHeight: side,
                    backgroundColor: block.isLargest ? c.properties : c.propertiesStep2,
                  },
                  !block.amount && { backgroundColor: c.surface },
                ]}
              >
                <Text
                  style={[
                    block.amount ? textStyles.price : textStyles.note,
                    styles.centre,
                    { color: c.ink },
                  ]}
                  numberOfLines={block.amount ? 1 : undefined}
                  adjustsFontSizeToFit={block.amount !== null}
                >
                  {block.amount ?? 'Not stated'}
                </Text>
                {block.amount ? (
                  <Text style={[textStyles.caption, { color: c.ink }]}>sq ft</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </>
  );
}

function Facts({ listings }: { listings: readonly PublicListing[] }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const rows = compareRows(listings);
  if (rows.length === 0) return null;
  // Large text leaves a third of the screen too narrow for a word: one line per property instead.
  const isStacked = fontScale > stackFromScale;
  // "Semi-furnished" fits a third of a 320 screen only one size down.
  const value = width < 360 ? textStyles.noteStrong : textStyles.labelSmall;
  return (
    <>
      <Title>Facts</Title>
      {rows.map((row, index) => (
        <View
          key={row.label}
          style={[styles.fact, index > 0 && [styles.divided, { borderColor: c.line }]]}
          accessible
          accessibilityLabel={`${row.label}. ${listings.map((listing, at) => `${nameOf(listing)}: ${row.values[at]}`).join('. ')}`}
        >
          <Text style={[textStyles.note, { color: c.muted }]}>{row.label}</Text>
          <View style={isStacked ? styles.stacked : styles.columns}>
            {listings.map((listing, at) => (
              <Text
                key={listing.listingCode}
                style={[value, !isStacked && styles.column, { color: c.ink }]}
              >
                {isStacked
                  ? `${homeName(listing)}, ${placeOf(listing)}: ${row.values[at]}`
                  : row.values[at]}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: GAP },
  column: { flex: 1 },
  card: { borderRadius: radius.control, borderCurve: 'continuous', boxShadow: shadows.card },
  photo: {
    height: 120 * scale,
    borderTopLeftRadius: radius.control,
    borderTopRightRadius: radius.control,
    overflow: 'hidden',
  },
  remove: { position: 'absolute', top: 4, right: 4 },
  words: { padding: 8, gap: 2 },
  title: { marginTop: 32, marginBottom: 14 },
  bars: { alignItems: 'flex-end', borderBottomWidth: 2 },
  bar: { flex: 1, gap: 8 },
  fill: {
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 10,
    borderTopLeftRadius: radius.segment,
    borderTopRightRadius: radius.segment,
  },
  lowest: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.badge },
  centre: { textAlign: 'center' },
  above: { alignItems: 'center' },
  pressed: { opacity: 0.75 },
  sizes: { alignItems: 'center' },
  size: { flex: 1, alignItems: 'center' },
  block: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  fact: { gap: 4, paddingVertical: 14 },
  divided: { borderTopWidth: 1 },
  stacked: { gap: 6 },
  see: { marginTop: 8 },
  footnote: { marginTop: 14 },
});
