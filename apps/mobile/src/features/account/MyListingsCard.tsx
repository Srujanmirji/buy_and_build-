import { router, useSegments } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useMyListings } from '@/features/estate/useListings';
import { ownListPath } from '@/features/navigation/sections';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TILES = [
  { status: 'published', label: 'Live' },
  { status: 'paused', label: 'Paused' },
  { status: 'draft', label: 'Draft' },
] as const;
/** Holds a tile's number line open until the counts arrive. */
const NO_NUMBER_YET = '\u00a0';
/** A tile's least width at normal text: narrower than this and it takes the next row. */
const TILE_BASIS = 80;

/**
 * The card into My listings: a house, and how many are live, paused and still
 * drafts.
 */
export function MyListingsCard({
  title,
  userId,
}: {
  title: string;
  userId: string;
}) {
  const c = useColors();
  const segments = useSegments();
  const listings = useMyListings(userId);
  const { fontScale } = useWindowDimensions();
  const counts = listings.data
    ? TILES.map((tile) => ({
        ...tile,
        value: listings.data.filter((each) => each.status === tile.status).length,
      }))
    : null;
  const hasFailed = !counts && listings.isError;

  return (
    <Pressable
      onPress={() => router.push(ownListPath(segments, '/sell/listings'))}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        ...(counts ?? []).map((tile) => `${tile.value} ${tile.label.toLowerCase()}`),
      ].join(', ')}
      style={({ pressed }) => [styles.card, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <View style={styles.titleRow}>
        <View style={styles.photo}>
          <Photo source={PICTURES.villaBanner} />
        </View>
        <Text style={[textStyles.heading, styles.title, { color: c.ink }]}>{title}</Text>
        <Icon name="chevronRight" size={20} color={c.ink} />
      </View>
          {hasFailed ? (
            <Text
              style={[textStyles.note, styles.problem, { color: c.danger }]}
              accessibilityRole="alert"
            >
              Couldn’t load your listings. Open this to try again.
            </Text>
          ) : (
            <View style={styles.tiles}>
              {TILES.map((tile, index) => (
                <View
                  key={tile.status}
                  style={[
                    styles.tile,
                    {
                      flexBasis: TILE_BASIS * fontScale,
                      backgroundColor: c.surface,
                    },
                  ]}
                >
                  <Text style={[textStyles.heading, { color: c.ink }]}>
                    {counts?.[index]?.value ?? NO_NUMBER_YET}
                  </Text>
                  <Text style={[textStyles.note, { color: c.muted }]}>{tile.label}</Text>
                </View>
              ))}
            </View>
          )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { width: 64, height: 64, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  tile: {
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  problem: { marginTop: 8 },
  pressed: { transform: [{ scale: 0.99 }] },
});
